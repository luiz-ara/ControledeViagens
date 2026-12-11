using System;
using System.Linq;
using System.Threading.Tasks;
using ControleViagensAPI.Attributes;
using ControleViagensAPI.Data;
using ControleViagensAPI.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ControleViagensAPI.Controllers
{
    /// <summary>
    /// Licenciamento por empresa (tenant): quantidade de usuários e período de validade.
    /// </summary>
    [ApiController]
    [Route("api/licenses")]
    [Authorize]
    public class LicensesController : ControllerBase
    {
        private readonly ApplicationDbContext _db;

        public LicensesController(ApplicationDbContext db) => _db = db;

        /// <summary>Retorna a licença ativa da empresa e uso atual de usuários.</summary>
        [HttpGet("tenant")]
        public async Task<IActionResult> GetTenantLicense()
        {
            var license = await _db.Licenses
                .OrderByDescending(l => l.CreatedAt)
                .FirstOrDefaultAsync();

            var activeUsers = await _db.Users.CountAsync();

            return Ok(new
            {
                license,
                activeUsers,
                availableSlots = license?.MaxUsers != null
                    ? Math.Max(0, license.MaxUsers.Value - activeUsers)
                    : (int?)null
            });
        }

        public record CreateLicenseReq(
            string? LicenseKey,
            int MaxUsers,
            int? Days = null,
            DateTime? ExpirationDate = null);

        [HttpPost]
        [RequirePermission("root:access")]
        public async Task<IActionResult> Create([FromBody] CreateLicenseReq req)
        {
            if (req.MaxUsers < 1)
                return BadRequest("A quantidade de usuários deve ser pelo menos 1.");

            DateTime expiresAt;
            if (req.ExpirationDate.HasValue)
                expiresAt = req.ExpirationDate.Value.ToUniversalTime();
            else
                expiresAt = DateTime.UtcNow.AddDays(req.Days ?? 365);

            // Desativa licenças anteriores da mesma empresa
            var previous = await _db.Licenses.Where(l => l.IsActive).ToListAsync();
            foreach (var old in previous)
            {
                old.IsActive = false;
                old.UpdatedAt = DateTime.UtcNow;
            }

            var license = new License
            {
                LicenseKey = string.IsNullOrWhiteSpace(req.LicenseKey)
                    ? $"EMP-{DateTime.UtcNow:yyyyMMdd}-{Guid.NewGuid():N}"[..32]
                    : req.LicenseKey.Trim(),
                MaxUsers = req.MaxUsers,
                ExpirationDate = expiresAt,
                IsActive = true,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };

            _db.Licenses.Add(license);
            await _db.SaveChangesAsync();
            return Ok(license);
        }

        public record ToggleLicenseReq(bool IsActive);

        [HttpPut("{id}/toggle")]
        [RequirePermission("root:access")]
        public async Task<IActionResult> Toggle(int id, [FromBody] ToggleLicenseReq req)
        {
            var lic = await _db.Licenses.FindAsync(id);
            if (lic == null) return NotFound();
            lic.IsActive = req.IsActive;
            lic.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();
            return Ok(lic);
        }

        public record RenewLicenseReq(int? Days = null, DateTime? ExpirationDate = null, int? MaxUsers = null);

        [HttpPut("{id}/renew")]
        [RequirePermission("root:access")]
        public async Task<IActionResult> Renew(int id, [FromBody] RenewLicenseReq req)
        {
            var lic = await _db.Licenses.FindAsync(id);
            if (lic == null) return NotFound();

            if (req.ExpirationDate.HasValue)
                lic.ExpirationDate = req.ExpirationDate.Value.ToUniversalTime();
            else if (req.Days.HasValue)
                lic.ExpirationDate = DateTime.UtcNow.AddDays(req.Days.Value);

            if (req.MaxUsers.HasValue && req.MaxUsers.Value >= 1)
                lic.MaxUsers = req.MaxUsers.Value;

            lic.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();
            return Ok(lic);
        }
    }
}
