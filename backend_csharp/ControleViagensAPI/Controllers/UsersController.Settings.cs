using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using ControleViagensAPI.Data;
using ControleViagensAPI.Models;
using Microsoft.AspNetCore.Http;

namespace ControleViagensAPI.Controllers
{
    public partial class UsersController : ControllerBase
    {
        [HttpGet("{id}/settings")]
        [Authorize]
        public async Task<IActionResult> GetUserSettings(int id, [FromServices] ApplicationDbContext db)
        {
            if (!CanManageUserOrSelf(id)) return Forbid();
            var settings = await db.UserSettings.FirstOrDefaultAsync(s => s.UserId == id);
            return Ok(settings);
        }

        public class UpdateSettingsDto
        {
            public string? ThemeColor { get; set; }
            public string? SecondaryColor { get; set; }
            public string? CompanyName { get; set; }
            public string? CompanyTaxId { get; set; }
            public string? CompanyAddress { get; set; }
            public string? CompanyPhone { get; set; }
            public string? CompanyEmail { get; set; }
            public string? ReportTitle { get; set; }
            public string? DocumentTypesJson { get; set; }
            public string? ExtraConfigJson { get; set; }
        }

        [HttpPut("{id}/settings")]
        [Authorize]
        public async Task<IActionResult> UpdateUserSettings(int id, [FromBody] UpdateSettingsDto dto, [FromServices] ApplicationDbContext db)
        {
            if (!CanManageUserOrSelf(id)) return Forbid();
            var settings = await db.UserSettings.FirstOrDefaultAsync(s => s.UserId == id);
            if (settings == null)
            {
                settings = new UserSettings { UserId = id };
                db.UserSettings.Add(settings);
            }

            settings.ThemeColor = dto.ThemeColor ?? settings.ThemeColor;
            settings.SecondaryColor = dto.SecondaryColor ?? settings.SecondaryColor;
            settings.CompanyName = dto.CompanyName ?? settings.CompanyName;
            settings.CompanyTaxId = dto.CompanyTaxId ?? settings.CompanyTaxId;
            settings.CompanyAddress = dto.CompanyAddress ?? settings.CompanyAddress;
            settings.CompanyPhone = dto.CompanyPhone ?? settings.CompanyPhone;
            settings.CompanyEmail = dto.CompanyEmail ?? settings.CompanyEmail;
            settings.ReportTitle = dto.ReportTitle ?? settings.ReportTitle;
            settings.DocumentTypesJson = dto.DocumentTypesJson ?? settings.DocumentTypesJson;
            settings.ExtraConfigJson = dto.ExtraConfigJson ?? settings.ExtraConfigJson;

            await db.SaveChangesAsync();
            return Ok(settings);
        }

        [HttpPost("{id}/settings/upload-banner")]
        [Authorize]
        public async Task<IActionResult> UploadUserBanner(int id, IFormFile file, [FromServices] ApplicationDbContext db, [FromServices] IWebHostEnvironment env)
        {
            if (!CanManageUserOrSelf(id)) return Forbid();
            if (file == null || file.Length == 0 || file.Length > MaxUserImageBytes) return BadRequest("Arquivo inválido ou acima do limite (5 MB).");
            var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (!AllowedUserImageExtensions.Contains(ext)) return BadRequest("Formato de imagem não permitido.");
            var settings = await db.UserSettings.FirstOrDefaultAsync(s => s.UserId == id) ?? new UserSettings { UserId = id };
            if (settings.Id == 0) db.UserSettings.Add(settings);

            var webRoot = env.WebRootPath ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
            var folder = Path.Combine(webRoot, "uploads", "user-banners");
            if (!Directory.Exists(folder)) Directory.CreateDirectory(folder);

            var fileName = $"{id}-{Guid.NewGuid()}{ext}";
            var filePath = Path.Combine(folder, fileName);
            using (var stream = new FileStream(filePath, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            settings.BannerUrl = $"/uploads/user-banners/{fileName}";
            await db.SaveChangesAsync();
            return Ok(new { bannerUrl = settings.BannerUrl });
        }

        [HttpPost("{id}/settings/upload-report-logo")]
        [Authorize]
        public async Task<IActionResult> UploadUserReportLogo(int id, IFormFile file, [FromServices] ApplicationDbContext db, [FromServices] IWebHostEnvironment env)
        {
            if (!CanManageUserOrSelf(id)) return Forbid();
            if (file == null || file.Length == 0 || file.Length > MaxUserImageBytes) return BadRequest("Arquivo inválido ou acima do limite (5 MB).");
            var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (!AllowedUserImageExtensions.Contains(ext)) return BadRequest("Formato de imagem não permitido.");
            var settings = await db.UserSettings.FirstOrDefaultAsync(s => s.UserId == id) ?? new UserSettings { UserId = id };
            if (settings.Id == 0) db.UserSettings.Add(settings);

            var webRoot = env.WebRootPath ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
            var folder = Path.Combine(webRoot, "uploads", "user-report-logos");
            if (!Directory.Exists(folder)) Directory.CreateDirectory(folder);

            var fileName = $"{id}-{Guid.NewGuid()}{ext}";
            var filePath = Path.Combine(folder, fileName);
            using (var stream = new FileStream(filePath, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            settings.ReportLogoUrl = $"/uploads/user-report-logos/{fileName}";
            await db.SaveChangesAsync();
            return Ok(new { reportLogoUrl = settings.ReportLogoUrl });
        }

        [HttpPost("{id}/settings/upload-company-logo")]
        [Authorize]
        public async Task<IActionResult> UploadUserCompanyLogo(int id, IFormFile file, [FromServices] ApplicationDbContext db, [FromServices] IWebHostEnvironment env)
        {
            if (!CanManageUserOrSelf(id)) return Forbid();
            if (file == null || file.Length == 0 || file.Length > MaxUserImageBytes) return BadRequest("Arquivo inválido ou acima do limite (5 MB).");
            var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (!AllowedUserImageExtensions.Contains(ext)) return BadRequest("Formato de imagem não permitido.");
            var settings = await db.UserSettings.FirstOrDefaultAsync(s => s.UserId == id) ?? new UserSettings { UserId = id };
            if (settings.Id == 0) db.UserSettings.Add(settings);

            var webRoot = env.WebRootPath ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
            var folder = Path.Combine(webRoot, "uploads", "user-company-logos");
            if (!Directory.Exists(folder)) Directory.CreateDirectory(folder);

            var fileName = $"{id}-{Guid.NewGuid()}{ext}";
            var filePath = Path.Combine(folder, fileName);
            using (var stream = new FileStream(filePath, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            settings.CompanyLogoUrl = $"/uploads/user-company-logos/{fileName}";
            await db.SaveChangesAsync();
            return Ok(new { companyLogoUrl = settings.CompanyLogoUrl });
        }
    }
}
