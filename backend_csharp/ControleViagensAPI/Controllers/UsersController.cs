using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ControleViagensAPI.Data;
using ControleViagensAPI.Models;
using ControleViagensAPI.Middleware;
using ControleViagensAPI.Attributes;
using Microsoft.AspNetCore.Http;
using System.IO;
using System.Security.Claims;
using Microsoft.Extensions.Caching.Memory;

namespace ControleViagensAPI.Controllers
{
    [ApiController]
    [Route("api/users")]
    [Authorize]
    public partial class UsersController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly IWebHostEnvironment _environment;
        private readonly Microsoft.Extensions.Caching.Memory.IMemoryCache _cache;

        public UsersController(ApplicationDbContext context, IWebHostEnvironment environment, Microsoft.Extensions.Caching.Memory.IMemoryCache cache)
        {
            _context = context;
            _environment = environment;
            _cache = cache;
        }

        public class UserCreateDTO
        {
            public string Username { get; set; } = string.Empty;
            public string Email { get; set; } = string.Empty;
            public string Password { get; set; } = string.Empty;
            public int RoleId { get; set; }
            public Guid? TenantId { get; set; } // Opcional - se não fornecido, usa o do usuário logado
        }

        public class UserUpdateDTO
        {
            public int Id { get; set; }
            public string Username { get; set; } = string.Empty;
            public string Email { get; set; } = string.Empty;
            public int RoleId { get; set; }
            public string? Password { get; set; }
        }

        [HttpGet]
        [RequirePermission("users:view")]
        public async Task<IActionResult> GetUsers(
            [FromQuery] string? name,
            [FromQuery] string? email,
            [FromQuery] int? roleId)
        {
            var query = _context.Users.Include(u => u.Role).AsQueryable();

            if (!string.IsNullOrWhiteSpace(name))
            {
                var term = name.Trim();
                query = query.Where(u => u.Username.Contains(term));
            }
            if (!string.IsNullOrWhiteSpace(email))
            {
                var term = email.Trim();
                query = query.Where(u => u.Email.Contains(term));
            }
            if (roleId.HasValue && roleId.Value > 0)
            {
                query = query.Where(u => u.RoleId == roleId.Value);
            }

            var users = await query
                .OrderBy(u => u.Username)
                .Select(u => new
                {
                    u.Id,
                    u.Username,
                    u.Email,
                    Role = new
                    {
                        u.Role.Id,
                        u.Role.Name
                    },
                    u.CreatedAt,
                    u.UpdatedAt
                })
                .ToListAsync();

            return Ok(users);
        }

        [HttpGet("{id}")]
        [RequirePermission("users:view")]
        public async Task<IActionResult> GetUser(int id)
        {
            var user = await _context.Users
                .Include(u => u.Role)
                .ThenInclude(r => r.RolePermissions)
                .ThenInclude(rp => rp.Permission)
                .FirstOrDefaultAsync(u => u.Id == id);

            if (user == null)
            {
                return NotFound();
            }

            var permissions = user.Role.RolePermissions
                .Select(rp => rp.Permission.Name)
                .ToList();

            var result = new
            {
                user.Id,
                user.Username,
                user.Email,
                Role = new
                {
                    user.Role.Id,
                    user.Role.Name,
                    Permissions = permissions
                },
                user.CreatedAt,
                user.UpdatedAt
            };

            return Ok(result);
        }

        [HttpPost]
        [RequirePermission("users:create")]
        public async Task<IActionResult> CreateUser([FromBody] UserCreateDTO userCreate)
        {
            if (userCreate == null)
            {
                return BadRequest(new { message = "Dados do usuário são obrigatórios" });
            }

            if (string.IsNullOrWhiteSpace(userCreate.Username) ||
                string.IsNullOrWhiteSpace(userCreate.Email) ||
                string.IsNullOrWhiteSpace(userCreate.Password) ||
                userCreate.RoleId <= 0)
            {
                return BadRequest(new { message = "Username, Email, Senha e RoleId são obrigatórios" });
            }

            var usernameExists = await _context.Users.AnyAsync(u => u.Username == userCreate.Username);
            if (usernameExists)
            {
                return BadRequest(new { message = "Nome de usuário já existe" });
            }

            var emailExists = await _context.Users.AnyAsync(u => u.Email == userCreate.Email);
            if (emailExists)
            {
                return BadRequest(new { message = "Email já está em uso" });
            }

            var roleExists = await _context.Roles.AnyAsync(r => r.Id == userCreate.RoleId);
            if (!roleExists)
            {
                return BadRequest(new { message = "RoleId inválido" });
            }

            // Usar TenantId fornecido ou do usuário logado
            var tenantClaim = User.FindFirst("tenantId")?.Value;
            var currentTenantId = Guid.TryParse(tenantClaim, out var tid) ? tid : Guid.Empty;
            var finalTenantId = userCreate.TenantId ?? currentTenantId;

            if (finalTenantId == Guid.Empty)
            {
                return BadRequest(new { message = "TenantId não pode ser determinado" });
            }

            var newUser = new User
            {
                Username = userCreate.Username,
                Email = userCreate.Email,
                Password = BCrypt.Net.BCrypt.HashPassword(userCreate.Password),
                RoleId = userCreate.RoleId,
                TenantId = finalTenantId,
                CreatedAt = System.DateTime.UtcNow,
                UpdatedAt = System.DateTime.UtcNow
            };

            // Validar licença da empresa (quantidade de usuários e validade)
            var companyLicense = await _context.Licenses
                .IgnoreQueryFilters()
                .Where(l => l.TenantId == finalTenantId && l.IsActive && l.ExpirationDate > DateTime.UtcNow)
                .OrderByDescending(l => l.CreatedAt)
                .FirstOrDefaultAsync();

            if (companyLicense == null)
                return BadRequest("A empresa não possui licença ativa. Cadastre ou renove a licença antes de adicionar usuários.");

            if (companyLicense.MaxUsers.HasValue)
            {
                var currentUsers = await _context.Users
                    .IgnoreQueryFilters()
                    .CountAsync(u => u.TenantId == finalTenantId);
                if (currentUsers >= companyLicense.MaxUsers.Value)
                    return BadRequest($"Limite de usuários atingido ({companyLicense.MaxUsers.Value}). Renove ou aumente a licença da empresa.");
            }

            _context.Users.Add(newUser);
            await _context.SaveChangesAsync();

            var created = await _context.Users
                .Include(u => u.Role)
                .Where(u => u.Id == newUser.Id)
                .Select(u => new
                {
                    u.Id,
                    u.Username,
                    u.Email,
                    Role = new { u.Role.Id, u.Role.Name },
                    u.CreatedAt,
                    u.UpdatedAt
                })
                .FirstAsync();

            return CreatedAtAction(nameof(GetUser), new { id = newUser.Id }, created);
        }

        [HttpPut("{id}")]
        [RequirePermission("users:edit")]
        public async Task<IActionResult> UpdateUser(int id, [FromBody] UserUpdateDTO userUpdate)
        {
            if (id != userUpdate.Id)
            {
                return BadRequest();
            }

            var user = await _context.Users.FindAsync(id);
            if (user == null)
            {
                return NotFound();
            }

            // Atualizar apenas os campos permitidos
            user.Username = userUpdate.Username;
            user.Email = userUpdate.Email;
            user.RoleId = userUpdate.RoleId;
            user.UpdatedAt = System.DateTime.UtcNow;

            // Se uma nova senha foi fornecida, hash e atualiza
            if (!string.IsNullOrEmpty(userUpdate.Password))
            {
                user.Password = BCrypt.Net.BCrypt.HashPassword(userUpdate.Password);
            }

            try
            {
                await _context.SaveChangesAsync();
                _cache.Remove($"UserPerms_{id}");
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!UserExists(id))
                {
                    return NotFound();
                }
                else
                {
                    throw;
                }
            }

            return NoContent();
        }

        [HttpDelete("{id}")]
        [RequirePermission("users:delete")]
        public async Task<IActionResult> DeleteUser(int id)
        {
            var user = await _context.Users.FindAsync(id);
            if (user == null)
            {
                return NotFound();
            }

            _context.Users.Remove(user);
            await _context.SaveChangesAsync();
            _cache.Remove($"UserPerms_{id}");

            return NoContent();
        }

        private static readonly string[] AllowedUserImageExtensions = { ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg" };
        private const long MaxUserImageBytes = 5 * 1024 * 1024; // 5 MB

        private bool CanManageUserOrSelf(int targetUserId)
        {
            var currentUserId = int.TryParse(User.FindFirst(ClaimTypes.NameIdentifier)?.Value, out var uid) ? uid : 0;
            if (currentUserId == targetUserId) return true;
            var perms = HttpContext.Items["UserPermissions"] as List<string>;
            return perms != null && (perms.Contains("root:access") || perms.Contains("users:edit"));
        }

        [HttpPost("{id}/upload-logo")]
        [Authorize]
        public async Task<IActionResult> UploadLogo(int id, IFormFile file)
        {
            if (!CanManageUserOrSelf(id)) return Forbid();
            if (file == null || file.Length == 0 || file.Length > MaxUserImageBytes)
                return BadRequest("Arquivo inválido ou acima do limite (5 MB).");
            var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (!AllowedUserImageExtensions.Contains(ext))
                return BadRequest("Formato de imagem não permitido.");

            var user = await _context.Users.FindAsync(id);
            if (user == null) return NotFound();

            var webRoot = _environment.WebRootPath ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
            var folder = Path.Combine(webRoot, "uploads", "user-logos");
            if (!Directory.Exists(folder)) Directory.CreateDirectory(folder);
            var name = $"user-{id}{ext}";
            var path = Path.Combine(folder, name);
            using (var stream = new FileStream(path, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }
            var relative = $"/uploads/user-logos/{name}";
            user.LogoUrl = relative;
            await _context.SaveChangesAsync();
            return Ok(new { path = relative });
        }

        private bool UserExists(int id)
        {
            return _context.Users.Any(e => e.Id == id);
        }
    }
}