using Microsoft.AspNetCore.Mvc;
using System;
using System.Linq;
using System.Threading.Tasks;
using ControleViagensAPI.Models.DTOs;
using ControleViagensAPI.Services;
using Microsoft.AspNetCore.Authorization;
using ControleViagensAPI.Data;
using Microsoft.EntityFrameworkCore;
using ControleViagensAPI.Models;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Configuration;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;

namespace ControleViagensAPI.Controllers
{
    /// <summary>
    /// Controlador responsável por autenticação e autorização de usuários
    /// Gerencia login, refresh de tokens e validação de credenciais
    /// Suporta tanto autenticação simples quanto multi-tenant
    /// </summary>
    [ApiController]
    [Route("api/auth")]
    [AllowAnonymous] // Permite acesso sem autenticação para endpoints de login
    public class AuthController : ControllerBase
    {
        private readonly AuthService _authService; // Serviço legado de autenticação
        private readonly ApplicationDbContext _db; // Contexto do banco de dados
        private readonly ITokenService _tokenService; // Serviço para geração de tokens JWT
        private readonly IConfiguration _config; // Configurações para reset seguro
        private readonly IEmailService _emailService;
        private readonly IAuditQueue _auditQueue;

        public AuthController(
            AuthService authService, 
            ApplicationDbContext db, 
            ITokenService tokenService, 
            IConfiguration config, 
            IEmailService emailService,
            IAuditQueue auditQueue)
        {
            _authService = authService;
            _db = db;
            _tokenService = tokenService;
            _config = config;
            _emailService = emailService;
            _auditQueue = auditQueue;
        }

        public record LoginTenantRequest(string Username, string Password, Guid TenantId);
    public record SimpleLoginRequest(string Username, string Password);
        public record TokenResponse(string AccessToken, string RefreshToken, Guid TenantId, int UserId, string Role, string? LogoUrl);
        public record ResetAdminRequest(string Token, string NewPassword);
        public record ChangePasswordRequest(string CurrentPassword, string NewPassword);
        public record ForgotPasswordRequest(string Email);
        public record ResetPasswordRequest(string Token, string NewPassword);

        /// <summary>
        /// Realiza login simples sem especificar tenant
        /// Busca automaticamente o tenant do usuário e redireciona para login multi-tenant
        /// </summary>
        /// <param name="req">Dados de login (username/email e senha)</param>
        /// <returns>Token de acesso e informações do usuário</returns>
        [HttpPost("login-simple")]
        [AllowAnonymous]
        [EnableRateLimiting("auth")]
        public async Task<IActionResult> LoginSimple([FromBody] SimpleLoginRequest req)
        {
            if (req == null || string.IsNullOrWhiteSpace(req.Username))
                return BadRequest("Invalid payload");

            // Buscar usuário e descobrir TenantId automaticamente
            var user = await _db.Users
                .IgnoreQueryFilters()
                .Include(u => u.Role)
                .ThenInclude(r => r.RolePermissions)
                .ThenInclude(rp => rp.Permission)
                .FirstOrDefaultAsync(u => u.Email == req.Username || u.Username == req.Username);

            if (user == null) return Unauthorized("Credenciais inválidas");

            // Usar o TenantId do usuário encontrado
            var tenantReq = new LoginTenantRequest(req.Username, req.Password, user.TenantId);
            return await LoginMultiTenant(tenantReq);
        }

        [HttpPost("login-tenant")]
        [AllowAnonymous]
        [EnableRateLimiting("auth")]
        public async Task<IActionResult> LoginTenant([FromBody] LoginTenantRequest req)
        {
            if (req == null || req.TenantId == Guid.Empty || string.IsNullOrWhiteSpace(req.Username))
                return BadRequest("Invalid payload");
            return await LoginMultiTenant(req);
        }

        [HttpPost("login")] // mantém compatibilidade anterior aceitando Email/Password
        [EnableRateLimiting("auth")]
        public async Task<IActionResult> Login([FromBody] object body)
        {
            // Tentar desserializar novo formato (multi-tenant)
            try
            {
                var json = System.Text.Json.JsonSerializer.Serialize(body);
                var opts = new System.Text.Json.JsonSerializerOptions { PropertyNameCaseInsensitive = true };
                var mt = System.Text.Json.JsonSerializer.Deserialize<LoginTenantRequest>(json, opts);
                if (mt != null && mt.TenantId != Guid.Empty)
                {
                    return await LoginMultiTenant(mt);
                }
            }
            catch { }

            // Fallback para legado: usa AuthService existente
            try
            {
                var opts = new System.Text.Json.JsonSerializerOptions { PropertyNameCaseInsensitive = true };
                var request = System.Text.Json.JsonSerializer.Deserialize<LoginRequest>(System.Text.Json.JsonSerializer.Serialize(body), opts);
                if (request == null) return BadRequest("Invalid payload");
                var result = await _authService.Login(request.Email, request.Password);
                var (user, token) = result;
                if (user == null || token == null) return Unauthorized(new { message = "Email ou senha inválidos" });

                var response = new AuthResponse
                {
                    Id = user.Id,
                    Username = user.Username,
                    Email = user.Email,
                    Token = token,
                    Role = new RoleDTO
                    {
                        Id = user.Role?.Id ?? 0,
                        Name = user.Role?.Name ?? "unknown",
                        Permissions = user.Role?.RolePermissions?.Select(rp => rp.Permission?.Name).Where(n => n != null).Select(n => n!)?.ToArray() ?? Array.Empty<string>()
                    }
                };
                return Ok(response);
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = $"Erro interno: {ex.Message}" });
            }
        }

        private async Task<IActionResult> LoginMultiTenant(LoginTenantRequest req)
        {
            var user = await _db.Users
                .IgnoreQueryFilters()
                .Include(u => u.Role)
                .ThenInclude(r => r.RolePermissions)
                .ThenInclude(rp => rp.Permission)
                .FirstOrDefaultAsync(u => (u.Email == req.Username || u.Username == req.Username) && u.TenantId == req.TenantId);
            if (user == null)
            {
                var ip = GetClientIpAddress();
                _auditQueue.QueueAuditLog(new AuditLog
                {
                    TenantId = req.TenantId,
                    UserId = null,
                    Username = req.Username,
                    Action = "login_failed",
                    TableName = "auth",
                    RecordId = null,
                    ChangesJson = null,
                    IpAddress = ip
                });
                return Unauthorized("Invalid credentials");
            }

            // Verificar senha: todos os usuários precisam validar senha via BCrypt
            var isLuizAdmin = string.Equals(user.Email, "luiz@admin.com", StringComparison.OrdinalIgnoreCase);
            var passwordOk = false;
            try
            {
                passwordOk = BCrypt.Net.BCrypt.Verify(req.Password, user.Password);
            }
            catch (Exception)
            {
                passwordOk = false;
            }

            if (!passwordOk)
            {
                var ip = GetClientIpAddress();
                _auditQueue.QueueAuditLog(new AuditLog
                {
                    TenantId = req.TenantId,
                    UserId = user.Id,
                    Username = user.Username,
                    Action = "login_failed",
                    TableName = "auth",
                    RecordId = user.Id.ToString(),
                    ChangesJson = null,
                    IpAddress = ip
                });
                return Unauthorized("Invalid credentials");
            }

            // Admin raiz pode acessar sem licença; demais exigem licença ativa da empresa
            if (!isLuizAdmin)
            {
                var companyLicense = await _db.Licenses
                    .IgnoreQueryFilters()
                    .Where(l => l.TenantId == req.TenantId && l.IsActive && l.ExpirationDate > DateTime.UtcNow)
                    .OrderByDescending(l => l.CreatedAt)
                    .FirstOrDefaultAsync();

                if (companyLicense == null)
                {
                    return Unauthorized(new
                    {
                        code = "LICENSE_EXPIRED",
                        message = "A licença da empresa está expirada ou inativa. Entre em contato com o administrador do sistema para renovar o acesso."
                    });
                }
            }

            var (access, refresh) = _tokenService.GenerateTokens(user, req.TenantId);
            
            var clientIp = GetClientIpAddress();
            _auditQueue.QueueAuditLog(new AuditLog
            {
                TenantId = req.TenantId,
                UserId = user.Id,
                Username = user.Username,
                Action = "login_success",
                TableName = "auth",
                RecordId = user.Id.ToString(),
                ChangesJson = null,
                IpAddress = clientIp
            });

            var permissions = user.Role?.RolePermissions
                ?.Select(rp => rp.Permission?.Name)
                ?.Where(n => n != null)
                ?.Select(n => n!)
                ?.ToArray() ?? Array.Empty<string>();

            // Definir cookies com HttpOnly
            SetAuthCookies(access, refresh.Token);

            // Resposta rica para frontend liberar menus e ações
            return Ok(new
            {
                AccessToken = access,
                RefreshToken = refresh.Token,
                Id = user.Id,
                Username = user.Username,
                Email = user.Email,
                TenantId = req.TenantId,
                LogoUrl = user.LogoUrl,
                Role = new RoleDTO
                {
                    Id = user.Role?.Id ?? 0,
                    Name = user.Role?.Name ?? "user",
                    Permissions = permissions
                }
            });
        }

        public record RefreshRequest(string? RefreshToken, Guid TenantId);

        private async Task RevokeUserRefreshTokensAsync(int userId)
        {
            var activeTokens = await _db.RefreshTokens
                .IgnoreQueryFilters()
                .Where(r => r.UserId == userId && !r.Revoked)
                .ToListAsync();
            if (activeTokens.Count > 0)
            {
                foreach (var t in activeTokens)
                {
                    t.Revoked = true;
                }
                await _db.SaveChangesAsync();
            }
        }

        [HttpPost("logout")]
        public async Task<IActionResult> Logout()
        {
            try
            {
                var userIdStr = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
                if (string.IsNullOrEmpty(userIdStr) || !int.TryParse(userIdStr, out int userId))
                {
                    return Unauthorized("Usuário não autenticado");
                }
                var username = User.Identity?.Name ?? User.FindFirst("username")?.Value;
                var tenantIdStr = User.FindFirst("tenantId")?.Value;
                Guid.TryParse(tenantIdStr, out var tenantId);

                await RevokeUserRefreshTokensAsync(userId);

                var ip = GetClientIpAddress();
                _auditQueue.QueueAuditLog(new AuditLog
                {
                    TenantId = tenantId,
                    UserId = userId == 0 ? null : userId,
                    Username = username,
                    Action = "logout",
                    TableName = "auth",
                    RecordId = userId == 0 ? null : userId.ToString(),
                    IpAddress = ip
                });
            }
            catch { }

            // Limpar os cookies de autenticação
            ClearAuthCookies();

            await HttpContext.SignOutAsync(JwtBearerDefaults.AuthenticationScheme);
            return Ok(new { message = "logout_ok" });
        }

        /// <summary>
        /// Endpoint de manutenção para resetar a senha do admin luiz@admin.com
        /// Protegido por token de reset em appsettings: AdminReset:Token
        /// </summary>
        [HttpPost("reset-admin-password")]
        [AllowAnonymous]
        [EnableRateLimiting("auth")]
        public async Task<IActionResult> ResetAdminPassword([FromBody] ResetAdminRequest req)
        {
            if (req == null || string.IsNullOrWhiteSpace(req.Token) || string.IsNullOrWhiteSpace(req.NewPassword))
                return BadRequest("Invalid payload");

            var expected = _config["AdminReset:Token"] ?? string.Empty;
            if (string.IsNullOrWhiteSpace(expected))
            {
                // Bloqueia se não configurado
                return StatusCode(503, new { message = "Reset token não configurado" });
            }

            var providedBytes = Encoding.UTF8.GetBytes(req.Token);
            var expectedBytes = Encoding.UTF8.GetBytes(expected);
            if (providedBytes.Length != expectedBytes.Length || !CryptographicOperations.FixedTimeEquals(providedBytes, expectedBytes))
                return Unauthorized("Token inválido");

            var user = await _db.Users.IgnoreQueryFilters().FirstOrDefaultAsync(u => u.Email == "luiz@admin.com");
            if (user == null) return NotFound("Usuário admin não encontrado");

            user.Password = BCrypt.Net.BCrypt.HashPassword(req.NewPassword);
            user.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();
            await RevokeUserRefreshTokensAsync(user.Id);

            return Ok(new { message = "Senha do admin redefinida com sucesso." });
        }

        [HttpPost("refresh")]
        public async Task<IActionResult> Refresh([FromBody] RefreshRequest req)
        {
            var refreshToken = Request.Cookies["refreshToken"] ?? req?.RefreshToken;
            if (string.IsNullOrEmpty(refreshToken))
                return Unauthorized("Invalid refresh token");

            var token = await _db.RefreshTokens.Include(r => r.User)
                .FirstOrDefaultAsync(r => r.Token == refreshToken && r.TenantId == req.TenantId);
            if (token == null || token.Revoked || token.ExpiresAt < DateTime.UtcNow)
                return Unauthorized("Invalid refresh token");

            token.Revoked = true;
            await _db.SaveChangesAsync();

            var (access, newRefresh) = _tokenService.GenerateTokens(token.User!, req.TenantId);
            // carregar permissões do usuário para o refresh também
            var user = await _db.Users
                .Include(u => u.Role)
                .ThenInclude(r => r.RolePermissions)
                .ThenInclude(rp => rp.Permission)
                .FirstOrDefaultAsync(u => u.Id == token.UserId);

            var permissions = user?.Role?.RolePermissions
                ?.Select(rp => rp.Permission?.Name)
                ?.Where(n => n != null)
                ?.Select(n => n!)
                ?.ToArray() ?? Array.Empty<string>();

            // Auditoria de refresh assíncrona
            _auditQueue.QueueAuditLog(new AuditLog
            {
                TenantId = req.TenantId,
                UserId = user?.Id ?? token.UserId,
                Username = user?.Username,
                Action = "token_refresh",
                TableName = "auth",
                RecordId = (user?.Id ?? token.UserId).ToString()
            });

            // Configurar novos cookies
            SetAuthCookies(access, newRefresh.Token);

            return Ok(new
            {
                AccessToken = access,
                RefreshToken = newRefresh.Token,
                Id = user?.Id ?? token.UserId,
                Username = user?.Username ?? string.Empty,
                Email = user?.Email ?? string.Empty,
                TenantId = req.TenantId,
                LogoUrl = user?.LogoUrl,
                Role = new RoleDTO
                {
                    Id = user?.Role?.Id ?? 0,
                    Name = user?.Role?.Name ?? "user",
                    Permissions = permissions
                }
            });
        }

        public record ProfileUpdateRequest(string Username, string Email, string? Password);

        [HttpGet("profile")]
        public async Task<IActionResult> GetProfile()
        {
            if (User?.Identity?.IsAuthenticated != true)
                return Unauthorized("User not authenticated");

            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
            var userId = userIdClaim != null && int.TryParse(userIdClaim.Value, out var parsedUserId) ? parsedUserId : 0;
            if (userId == 0)
                return Unauthorized("User ID not found");

            var user = await _db.Users
                .Include(u => u.Role)
                .FirstOrDefaultAsync(u => u.Id == userId);
            if (user == null)
                return NotFound();

            return Ok(new
            {
                user.Id,
                user.Username,
                user.Email,
                Role = new { user.Role.Id, user.Role.Name }
            });
        }

        [HttpPut("profile")]
        public async Task<IActionResult> UpdateProfile([FromBody] ProfileUpdateRequest req)
        {
            if (User?.Identity?.IsAuthenticated != true)
                return Unauthorized("User not authenticated");

            if (req == null || string.IsNullOrWhiteSpace(req.Username) || string.IsNullOrWhiteSpace(req.Email))
                return BadRequest(new { message = "Nome de usuário e e-mail são obrigatórios." });

            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
            var userId = userIdClaim != null && int.TryParse(userIdClaim.Value, out var parsedUserId) ? parsedUserId : 0;
            if (userId == 0)
                return Unauthorized("User ID not found");

            var user = await _db.Users.FindAsync(userId);
            if (user == null)
                return NotFound();

            var usernameTaken = await _db.Users.AnyAsync(u => u.Username == req.Username.Trim() && u.Id != userId);
            if (usernameTaken)
                return BadRequest(new { message = "Nome de usuário já existe." });

            var emailTaken = await _db.Users.AnyAsync(u => u.Email == req.Email.Trim() && u.Id != userId);
            if (emailTaken)
                return BadRequest(new { message = "E-mail já está em uso." });

            user.Username = req.Username.Trim();
            user.Email = req.Email.Trim();
            user.UpdatedAt = DateTime.UtcNow;

            if (!string.IsNullOrWhiteSpace(req.Password))
            {
                if (req.Password.Length < 6)
                    return BadRequest(new { message = "A nova senha deve ter pelo menos 6 caracteres." });
                user.Password = BCrypt.Net.BCrypt.HashPassword(req.Password);
            }

            await _db.SaveChangesAsync();
            if (!string.IsNullOrWhiteSpace(req.Password))
            {
                await RevokeUserRefreshTokensAsync(user.Id);
            }
            return Ok(new { message = "Perfil atualizado com sucesso.", user.Username, user.Email });
        }

        [HttpPost("change-password")]
        // Verificar autenticação manualmente pois a classe tem [AllowAnonymous]
        public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest req)
        {
            if (req == null || string.IsNullOrWhiteSpace(req.CurrentPassword) || string.IsNullOrWhiteSpace(req.NewPassword))
                return BadRequest("Current password and new password are required");

            // Verificar se o usuário está autenticado
            if (User?.Identity?.IsAuthenticated != true)
                return Unauthorized("User not authenticated");

            var userIdClaim = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier);
            var userId = userIdClaim != null && int.TryParse(userIdClaim.Value, out var parsedUserId) ? parsedUserId : 0;

            if (userId == 0)
                return Unauthorized("User ID not found");

            var user = await _db.Users.FindAsync(userId);
            if (user == null)
                return NotFound("User not found");

            // Verificar senha atual
            var passwordOk = BCrypt.Net.BCrypt.Verify(req.CurrentPassword, user.Password);
            if (!passwordOk)
                return BadRequest("Current password is incorrect");

            // Atualizar senha e revogar sessões antigas
            user.Password = BCrypt.Net.BCrypt.HashPassword(req.NewPassword);
            await _db.SaveChangesAsync();
            await RevokeUserRefreshTokensAsync(user.Id);

            // Log de auditoria
            try
            {
                var ip = GetClientIpAddress();
                _db.AuditLogs.Add(new AuditLog
                {
                    TenantId = user.TenantId,
                    UserId = user.Id,
                    Username = user.Username,
                    Action = "password_changed",
                    TableName = "auth",
                    RecordId = user.Id.ToString(),
                    ChangesJson = System.Text.Json.JsonSerializer.Serialize(new { passwordChanged = true }),
                    IpAddress = ip,
                    CreatedAt = DateTime.UtcNow
                });
                await _db.SaveChangesAsync();
            }
            catch { }

            return Ok(new { message = "Password changed successfully" });
        }

        [HttpPost("forgot-password")]
        [EnableRateLimiting("auth")]
        public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequest req)
        {
            if (req == null || string.IsNullOrWhiteSpace(req.Email))
            {
                return BadRequest(new { message = "Informe o e-mail cadastrado." });
            }

            var email = req.Email.Trim();
            var user = await _db.Users.IgnoreQueryFilters().FirstOrDefaultAsync(u => u.Email == email);
            if (user != null)
            {
                var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
                user.PasswordResetToken = token;
                user.PasswordResetExpiresAt = DateTime.UtcNow.AddHours(2);
                await _db.SaveChangesAsync();

                var baseUrl = (_config["App:PublicBaseUrl"] ?? "http://localhost:5173/ControleViagens").TrimEnd('/');
                var resetLink = $"{baseUrl}/login?reset={Uri.EscapeDataString(token)}";
                var body = $@"
<p>Olá, {user.Username}.</p>
<p>Recebemos uma solicitação para redefinir sua senha no <strong>Controle de Viagens</strong>.</p>
<p><a href=""{resetLink}"">Clique aqui para criar uma nova senha</a> (válido por 2 horas).</p>
<p>Se você não solicitou, ignore este e-mail.</p>";
                try
                {
                    await _emailService.SendAsync(user.Email, "Redefinição de senha - Controle de Viagens", body);
                }
                catch
                {
                    return StatusCode(503, new { message = "Não foi possível enviar o e-mail. Verifique a configuração SMTP do servidor." });
                }
            }

            return Ok(new { message = "Se o e-mail estiver cadastrado, você receberá as instruções para redefinir a senha." });
        }

        [HttpPost("reset-password")]
        [EnableRateLimiting("auth")]
        public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordRequest req)
        {
            if (req == null || string.IsNullOrWhiteSpace(req.Token) || string.IsNullOrWhiteSpace(req.NewPassword))
            {
                return BadRequest(new { message = "Token e nova senha são obrigatórios." });
            }

            if (req.NewPassword.Length < 6)
            {
                return BadRequest(new { message = "A nova senha deve ter pelo menos 6 caracteres." });
            }

            var user = await _db.Users.IgnoreQueryFilters().FirstOrDefaultAsync(u =>
                u.PasswordResetToken == req.Token &&
                u.PasswordResetExpiresAt != null &&
                u.PasswordResetExpiresAt > DateTime.UtcNow);

            if (user == null)
            {
                return BadRequest(new { message = "Link inválido ou expirado. Solicite uma nova redefinição de senha." });
            }

            user.Password = BCrypt.Net.BCrypt.HashPassword(req.NewPassword);
            user.PasswordResetToken = null;
            user.PasswordResetExpiresAt = null;
            await _db.SaveChangesAsync();
            await RevokeUserRefreshTokensAsync(user.Id);

            return Ok(new { message = "Senha redefinida com sucesso. Você já pode entrar no sistema." });
        }

        private void SetAuthCookies(string accessToken, string refreshToken)
        {
            var secure = Request.IsHttps;
            
            var cookieOptions = new CookieOptions
            {
                HttpOnly = true,
                Secure = secure,
                SameSite = SameSiteMode.Lax,
                Expires = DateTimeOffset.UtcNow.AddHours(24)
            };

            Response.Cookies.Append("accessToken", accessToken, cookieOptions);

            var refreshCookieOptions = new CookieOptions
            {
                HttpOnly = true,
                Secure = secure,
                SameSite = SameSiteMode.Lax,
                Expires = DateTimeOffset.UtcNow.AddDays(7)
            };

            Response.Cookies.Append("refreshToken", refreshToken, refreshCookieOptions);
        }

        private void ClearAuthCookies()
        {
            var secure = Request.IsHttps;
            
            var cookieOptions = new CookieOptions
            {
                HttpOnly = true,
                Secure = secure,
                SameSite = SameSiteMode.Lax,
                Expires = DateTimeOffset.UtcNow.AddDays(-1)
            };
            
            Response.Cookies.Delete("accessToken", cookieOptions);
            Response.Cookies.Delete("refreshToken", cookieOptions);
        }

        private string? GetClientIpAddress()
        {
            var ip = HttpContext.Connection.RemoteIpAddress?.ToString();
            if (string.IsNullOrEmpty(ip) || ip == "::1" || ip == "127.0.0.1")
            {
                // Tentar capturar IP real através de headers de proxy
                ip = HttpContext.Request.Headers["X-Forwarded-For"].FirstOrDefault()?.Split(',').FirstOrDefault()?.Trim();
                if (string.IsNullOrEmpty(ip))
                    ip = HttpContext.Request.Headers["X-Real-IP"].FirstOrDefault();
                if (string.IsNullOrEmpty(ip))
                    ip = HttpContext.Request.Headers["CF-Connecting-IP"].FirstOrDefault();
            }
            return ip;
        }
    }
}
