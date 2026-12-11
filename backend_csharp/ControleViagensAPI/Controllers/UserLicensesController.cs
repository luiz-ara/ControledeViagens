using System;
using System.Linq;
using System.Threading.Tasks;
using System.Security.Claims;
using ControleViagensAPI.Attributes;
using ControleViagensAPI.Data;
using ControleViagensAPI.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ControleViagensAPI.Controllers
{
    [ApiController]
    [Route("api/user-licenses")]
    [Authorize]
    public class UserLicensesController : ControllerBase
    {
        private readonly ApplicationDbContext _db;
        public UserLicensesController(ApplicationDbContext db) { _db = db; }

        [HttpGet("user/{userId}")]
        public async Task<IActionResult> GetByUser(int userId)
        {
            var currentUserId = int.TryParse(User.FindFirst(ClaimTypes.NameIdentifier)?.Value, out var uid) ? uid : 0;
            var perms = HttpContext.Items["UserPermissions"] as List<string>;
            var isAdmin = perms != null && (perms.Contains("root:access") || perms.Contains("users:view"));
            if (!isAdmin && currentUserId != userId)
                return Forbid();

            var list = await _db.UserLicenses.Where(l => l.UserId == userId).OrderByDescending(l => l.CreatedAt).ToListAsync();
            return Ok(list);
        }

        public record CreateReq(int UserId, Guid TenantId, string LicenseKey, int? Days = null, DateTime? ExpiryDate = null);
        [HttpPost]
        [RequirePermission("root:access")]
        public async Task<IActionResult> Create([FromBody] CreateReq req)
        {
            DateTime expiresAt;
            
            if (req.ExpiryDate.HasValue)
            {
                expiresAt = req.ExpiryDate.Value;
                Console.WriteLine($"🗓️ Usando data específica: {expiresAt}");
            }
            else
            {
                var days = req.Days ?? 365;
                expiresAt = DateTime.UtcNow.AddDays(days);
                Console.WriteLine($"📅 Usando dias: {days} → {expiresAt}");
            }
            
            var license = new UserLicense
            {
                UserId = req.UserId,
                TenantId = req.TenantId,
                LicenseKey = req.LicenseKey,
                IsActive = true,
                CreatedAt = DateTime.UtcNow,
                ExpiresAt = expiresAt
            };
            
            Console.WriteLine($"💾 Salvando licença: {license.LicenseKey} → Expira: {license.ExpiresAt}");
            _db.UserLicenses.Add(license);
            await _db.SaveChangesAsync();
            return Ok(license);
        }

        public record ToggleReq(bool IsActive);
        [HttpPut("{id}/toggle")]
        [RequirePermission("root:access")]
        public async Task<IActionResult> Toggle(int id, [FromBody] ToggleReq req)
        {
            var lic = await _db.UserLicenses.FindAsync(id);
            if (lic == null) return NotFound();
            lic.IsActive = req.IsActive;
            lic.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();
            return Ok(lic);
        }

        public record RenewReq(int? Days = null, DateTime? ExpiryDate = null);
        [HttpPut("{id}/renew")]
        [RequirePermission("root:access")]
        public async Task<IActionResult> Renew(int id, [FromBody] RenewReq req)
        {
            var lic = await _db.UserLicenses.FindAsync(id);
            if (lic == null) return NotFound();
            
            if (req.ExpiryDate.HasValue)
            {
                lic.ExpiresAt = req.ExpiryDate.Value;
                Console.WriteLine($"🔄 Renovando para data específica: {lic.ExpiresAt}");
            }
            else
            {
                var days = req.Days ?? 365;
                lic.ExpiresAt = DateTime.UtcNow.AddDays(days);
                Console.WriteLine($"🔄 Renovando por {days} dias: {lic.ExpiresAt}");
            }
            
            lic.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();
            return Ok(lic);
        }
    }
}
