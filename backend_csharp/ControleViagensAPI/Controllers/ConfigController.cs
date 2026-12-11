using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.Threading.Tasks;
using ControleViagensAPI.Data;
using ControleViagensAPI.Models;
using ControleViagensAPI.Middleware;
using ControleViagensAPI.Attributes;
using System.IO;
using Microsoft.AspNetCore.Hosting;
using ControleViagensAPI.Services;
using Microsoft.Extensions.Caching.Memory;

namespace ControleViagensAPI.Controllers
{
    [ApiController]
    [Route("api/config")]
    [Authorize]
    public class ConfigController : ControllerBase
    {
        private static readonly string[] AllowedLogoExtensions = { ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg" };
        private const long MaxLogoBytes = 5 * 1024 * 1024; // 5 MB

        private readonly ApplicationDbContext _context;
        private readonly IWebHostEnvironment _env;
        private readonly IEmailService _emailService;
        private readonly Microsoft.Extensions.Caching.Memory.IMemoryCache _cache;
        private readonly ITenantProvider _tenantProvider;

        public ConfigController(ApplicationDbContext context, IWebHostEnvironment env, IEmailService emailService, Microsoft.Extensions.Caching.Memory.IMemoryCache cache, ITenantProvider tenantProvider)
        {
            _context = context;
            _env = env;
            _emailService = emailService;
            _cache = cache;
            _tenantProvider = tenantProvider;
        }

        public record TestSmtpRequest(string ToEmail);

        private static void ApplySmtpFields(Configuration target, Configuration source, bool overwritePassword)
        {
            target.SmtpEnabled = source.SmtpEnabled;
            target.SmtpHost = source.SmtpHost ?? string.Empty;
            target.SmtpPort = source.SmtpPort ?? 587;
            target.SmtpUser = source.SmtpUser ?? string.Empty;
            target.SmtpFrom = source.SmtpFrom ?? string.Empty;
            target.SmtpFromName = source.SmtpFromName ?? "Controle de Viagens";
            target.SmtpSecurityMode = EmailService.NormalizeSecurityMode(source.SmtpSecurityMode);
            if (overwritePassword || !string.IsNullOrWhiteSpace(source.SmtpPassword))
            {
                target.SmtpPassword = source.SmtpPassword ?? string.Empty;
            }
        }

        private object ProjectConfigResponse(Configuration config)
        {
            var perms = HttpContext.Items["UserPermissions"] as List<string>;
            var canViewSmtp = User?.Identity?.IsAuthenticated == true
                && perms != null
                && (perms.Contains("root:access") || perms.Contains("config:update") || perms.Contains("config:smtp"));

            if (canViewSmtp)
            {
                return new
                {
                    config.Id,
                    config.CompanyName,
                    config.CompanyLogo,
                    config.ReportLogo,
                    config.PrimaryColor,
                    config.SecondaryColor,
                    config.CompanyAddress,
                    config.CompanyPhone,
                    config.CompanyEmail,
                    config.CompanyDocument,
                    config.ReportTitle,
                    config.TimeoutMinutes,
                    config.TravelApprovalEnabled,
                    config.SmtpEnabled,
                    config.SmtpHost,
                    config.SmtpPort,
                    config.SmtpUser,
                    hasSmtpPassword = !string.IsNullOrWhiteSpace(config.SmtpPassword),
                    config.SmtpFrom,
                    config.SmtpFromName,
                    config.SmtpSecurityMode,
                    config.CreatedAt,
                    config.UpdatedAt
                };
            }

            return new
            {
                config.Id,
                config.CompanyName,
                config.CompanyLogo,
                config.ReportLogo,
                config.PrimaryColor,
                config.SecondaryColor,
                config.CompanyAddress,
                config.CompanyPhone,
                config.CompanyEmail,
                config.CompanyDocument,
                config.ReportTitle,
                config.TimeoutMinutes,
                config.TravelApprovalEnabled,
                config.SmtpEnabled
            };
        }

        [HttpGet("uploads/{**path}")]
        [AllowAnonymous]
        public IActionResult ServeUploadedFile(string path)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(path) || path.Contains(".."))
                    return NotFound();

                var normalizedRelative = path.Replace('\\', '/').TrimStart('/');
                // Bloqueia acesso público a comprovantes de despesas (devem usar /api/travels/expenses/download)
                if (normalizedRelative.StartsWith("expenses/", StringComparison.OrdinalIgnoreCase)
                    || normalizedRelative.Equals("expenses", StringComparison.OrdinalIgnoreCase))
                {
                    return NotFound();
                }

                var root = _env.WebRootPath ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
                var uploadsRoot = Path.GetFullPath(Path.Combine(root, "uploads"));
                if (!uploadsRoot.EndsWith(Path.DirectorySeparatorChar))
                    uploadsRoot += Path.DirectorySeparatorChar;

                var fullPath = Path.GetFullPath(Path.Combine(uploadsRoot, normalizedRelative));
                if (!fullPath.StartsWith(uploadsRoot, StringComparison.OrdinalIgnoreCase))
                    return NotFound();

                var extension = Path.GetExtension(fullPath).ToLowerInvariant();
                if (!AllowedLogoExtensions.Contains(extension))
                    return NotFound();

                if (!System.IO.File.Exists(fullPath))
                {
                    return NotFound();
                }

                var fileBytes = System.IO.File.ReadAllBytes(fullPath);
                var contentType = extension switch
                {
                    ".png" => "image/png",
                    ".jpg" or ".jpeg" => "image/jpeg",
                    ".gif" => "image/gif",
                    ".webp" => "image/webp",
                    ".svg" => "image/svg+xml",
                    _ => "application/octet-stream"
                };

                return File(fileBytes, contentType);
            }
            catch
            {
                return NotFound();
            }
        }

        private string GetConfigFolder()
        {
            var webRoot = _env.WebRootPath ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
            var folder = Path.Combine(webRoot, "config");
            if (!Directory.Exists(folder)) Directory.CreateDirectory(folder);
            return folder;
        }

        private string GetExpenseDocTypesFilePath() => Path.Combine(GetConfigFolder(), "expense-document-types.json");

        [HttpGet]
        [AllowAnonymous]
        public async Task<IActionResult> GetConfig()
        {
            try
            {
                var tenantId = _tenantProvider.CurrentTenantId;
                var cacheKey = $"Config_{tenantId}";
                if (!_cache.TryGetValue(cacheKey, out Configuration? config) || config == null)
                {
                    config = await _context.Configurations.FirstOrDefaultAsync();
                    if (config == null)
                    {
                        config = new Configuration
                        {
                            CompanyName = "Empresa Padrão",
                            PrimaryColor = "#007bff",
                            SecondaryColor = "#6c757d",
                            CompanyAddress = string.Empty,
                            CompanyPhone = string.Empty,
                            CompanyEmail = string.Empty,
                            CompanyDocument = string.Empty,
                            CompanyLogo = string.Empty,
                            ReportLogo = string.Empty,
                            TimeoutMinutes = 1, // Padrão: 1 minuto
                            CreatedAt = System.DateTime.UtcNow,
                            UpdatedAt = System.DateTime.UtcNow
                        };

                        _context.Configurations.Add(config);
                        await _context.SaveChangesAsync();
                    }

                    // Garantir que TimeoutMinutes tenha valor válido
                    if (!config.TimeoutMinutes.HasValue || config.TimeoutMinutes.Value <= 0)
                    {
                        config.TimeoutMinutes = 1;
                        await _context.SaveChangesAsync();
                    }

                    var cacheEntryOptions = new Microsoft.Extensions.Caching.Memory.MemoryCacheEntryOptions()
                        .SetSlidingExpiration(TimeSpan.FromMinutes(30));
                    _cache.Set(cacheKey, config, cacheEntryOptions);
                }

                return Ok(ProjectConfigResponse(config));
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Erro ao buscar configuração: {ex.Message}");
                return StatusCode(500, new { message = "Erro interno ao buscar configurações" });
            }
        }

        [HttpPut]
        [RequirePermission("config:update")]
        public async Task<IActionResult> UpdateConfig([FromBody] Configuration config)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            // Log para debug
            Console.WriteLine($"[ConfigController] UpdateConfig recebido - TimeoutMinutes: {config.TimeoutMinutes}");

            var existingConfig = await _context.Configurations.FirstOrDefaultAsync();
            if (existingConfig == null)
            {
                // Normalizar nulos para strings vazias para evitar NOT NULL no banco
                config.CompanyName = config.CompanyName ?? string.Empty;
                config.CompanyLogo = config.CompanyLogo ?? string.Empty;
                config.ReportLogo = config.ReportLogo ?? string.Empty;
                config.PrimaryColor = config.PrimaryColor ?? string.Empty;
                config.SecondaryColor = config.SecondaryColor ?? string.Empty;
                config.CompanyAddress = config.CompanyAddress ?? string.Empty;
                config.CompanyPhone = config.CompanyPhone ?? string.Empty;
                config.CompanyEmail = config.CompanyEmail ?? string.Empty;
                config.CompanyDocument = config.CompanyDocument ?? string.Empty;
                config.ReportTitle = config.ReportTitle ?? "Controle de gastos de viagens";
                config.TimeoutMinutes = config.TimeoutMinutes ?? 1;
                ApplySmtpFields(config, config, overwritePassword: true);
                Console.WriteLine($"[ConfigController] Nova configuração criada - TimeoutMinutes salvo: {config.TimeoutMinutes}");
                config.CreatedAt = System.DateTime.UtcNow;
                config.UpdatedAt = System.DateTime.UtcNow;
                _context.Configurations.Add(config);
            }
            else
            {
                var oldTimeout = existingConfig.TimeoutMinutes;
                existingConfig.CompanyName = config.CompanyName ?? existingConfig.CompanyName ?? string.Empty;
                existingConfig.CompanyLogo = config.CompanyLogo ?? existingConfig.CompanyLogo ?? string.Empty;
                existingConfig.ReportLogo = config.ReportLogo ?? existingConfig.ReportLogo ?? string.Empty;
                existingConfig.PrimaryColor = config.PrimaryColor ?? existingConfig.PrimaryColor ?? string.Empty;
                existingConfig.SecondaryColor = config.SecondaryColor ?? existingConfig.SecondaryColor ?? string.Empty;
                existingConfig.CompanyAddress = config.CompanyAddress ?? existingConfig.CompanyAddress ?? string.Empty;
                existingConfig.CompanyPhone = config.CompanyPhone ?? existingConfig.CompanyPhone ?? string.Empty;
                existingConfig.CompanyEmail = config.CompanyEmail ?? existingConfig.CompanyEmail ?? string.Empty;
                existingConfig.CompanyDocument = config.CompanyDocument ?? existingConfig.CompanyDocument ?? string.Empty;
                if (!string.IsNullOrWhiteSpace(config.ReportTitle))
                    existingConfig.ReportTitle = config.ReportTitle;
                if (config.TimeoutMinutes.HasValue)
                {
                    existingConfig.TimeoutMinutes = config.TimeoutMinutes.Value;
                }
                existingConfig.TravelApprovalEnabled = config.TravelApprovalEnabled;
                ApplySmtpFields(existingConfig, config, overwritePassword: false);
                Console.WriteLine($"[ConfigController] Configuração atualizada - TimeoutMinutes: {oldTimeout} -> {existingConfig.TimeoutMinutes}, TravelApprovalEnabled: {existingConfig.TravelApprovalEnabled}");
                existingConfig.UpdatedAt = System.DateTime.UtcNow;
            }

            await _context.SaveChangesAsync();
            var result = existingConfig ?? config;

            // Invalida o cache
            var tenantId = _tenantProvider.CurrentTenantId;
            var cacheKey = $"Config_{tenantId}";
            _cache.Remove(cacheKey);

            return Ok(ProjectConfigResponse(result));
        }

        // Suporte a POST para compatibilidade com o frontend
        [HttpPost]
        [RequirePermission("config:update")]
        public Task<IActionResult> CreateOrUpdate([FromBody] Configuration config)
        {
            return UpdateConfig(config);
        }

        [HttpPost("upload-logo")]
        [RequirePermission("config:update")]
        public async Task<IActionResult> UploadLogo(IFormFile file, [FromQuery] string type = "report")
        {
            if (file == null || file.Length == 0 || file.Length > MaxLogoBytes)
                return BadRequest(new { message = "Arquivo inválido ou acima do limite (5 MB)." });

            var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (!AllowedLogoExtensions.Contains(ext))
                return BadRequest(new { message = "Formato de imagem não permitido." });

            var uploadsFolder = Path.Combine(_env.WebRootPath ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot"), "uploads");
            if (!Directory.Exists(uploadsFolder))
                Directory.CreateDirectory(uploadsFolder);

            var fileName = $"{(type == "title" ? "title-logo" : "report-logo")}{ext}";
            var filePath = Path.Combine(uploadsFolder, fileName);
            using (var stream = new FileStream(filePath, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            var relativePath = $"/uploads/{fileName}";

            var config = await _context.Configurations.FirstOrDefaultAsync();
            if (config == null)
            {
                config = new Configuration { CreatedAt = System.DateTime.UtcNow, UpdatedAt = System.DateTime.UtcNow };
                _context.Configurations.Add(config);
            }

            if (type == "title")
                config.CompanyLogo = relativePath;
            else
                config.ReportLogo = relativePath;

            config.UpdatedAt = System.DateTime.UtcNow;
            await _context.SaveChangesAsync();

            // Invalida o cache
            var tenantId = _tenantProvider.CurrentTenantId;
            var cacheKey = $"Config_{tenantId}";
            _cache.Remove(cacheKey);

            return Ok(new { path = relativePath });
        }

        // Document types for expenses - stored as JSON file to avoid DB migrations
        [HttpGet("expense-document-types")]
        [AllowAnonymous]
        public IActionResult GetExpenseDocumentTypes()
        {
            try
            {
                var path = GetExpenseDocTypesFilePath();
                if (!System.IO.File.Exists(path))
                {
                    var defaults = new string[] { "Cupom Fiscal", "Nota Fiscal", "Recibo", "Nenhum" };
                    return Ok(defaults);
                }
                var json = System.IO.File.ReadAllText(path);
                var list = System.Text.Json.JsonSerializer.Deserialize<string[]>(json) ?? new string[0];
                return Ok(list);
            }
            catch
            {
                return Ok(new string[] { "Cupom Fiscal", "Nota Fiscal", "Recibo", "Nenhum" });
            }
        }

        [HttpPost("test-smtp")]
        [RequirePermission("config:update")]
        public async Task<IActionResult> TestSmtp([FromBody] TestSmtpRequest req)
        {
            if (req == null || string.IsNullOrWhiteSpace(req.ToEmail))
            {
                return BadRequest(new { message = "Informe o e-mail de destino para o teste." });
            }

            var dbConfig = await _context.Configurations.FirstOrDefaultAsync();
            if (dbConfig == null || dbConfig.SmtpEnabled != true || string.IsNullOrWhiteSpace(dbConfig.SmtpHost))
            {
                return BadRequest(new { message = "Configure e habilite o SMTP antes de testar." });
            }

            var settings = new EmailSettings
            {
                Enabled = true,
                Host = dbConfig.SmtpHost ?? string.Empty,
                Port = dbConfig.SmtpPort ?? 587,
                User = dbConfig.SmtpUser ?? string.Empty,
                Password = dbConfig.SmtpPassword ?? string.Empty,
                From = dbConfig.SmtpFrom ?? dbConfig.SmtpUser ?? string.Empty,
                FromName = dbConfig.SmtpFromName ?? "Controle de Viagens",
                SecurityMode = EmailService.NormalizeSecurityMode(dbConfig.SmtpSecurityMode),
            };

            try
            {
                await _emailService.SendWithSettingsAsync(
                    settings,
                    req.ToEmail.Trim(),
                    "Teste SMTP - Controle de Viagens",
                    "<p>Este é um e-mail de teste enviado pelas configurações do sistema.</p>");
                return Ok(new { message = "E-mail de teste enviado com sucesso." });
            }
                catch
                {
                    return StatusCode(500, new { message = "Falha ao enviar e-mail de teste. Verifique os dados SMTP." });
                }
        }

        [HttpPut("expense-document-types")]
        [RequirePermission("config:update")]
        public IActionResult SaveExpenseDocumentTypes([FromBody] string[] types)
        {
            try
            {
                var normalized = types?.Where(t => !string.IsNullOrWhiteSpace(t))
                    .Select(t => t.Trim())
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToArray() ?? Array.Empty<string>();
                var json = System.Text.Json.JsonSerializer.Serialize(normalized, new System.Text.Json.JsonSerializerOptions { WriteIndented = true });
                var path = GetExpenseDocTypesFilePath();
                System.IO.File.WriteAllText(path, json);
                return Ok(normalized);
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = "Erro ao salvar tipos de documento", error = ex.Message });
            }
        }
    }
}