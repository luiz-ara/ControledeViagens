using System;

namespace ControleViagensAPI.Models
{
    public class UserSettings : BaseEntity
    {
        public int UserId { get; set; }
        public virtual User? User { get; set; }

        // Visual/Theme
        public string? ThemeColor { get; set; }
        public string? SecondaryColor { get; set; }

        // Company data per user
        public string? CompanyName { get; set; }
        public string? CompanyTaxId { get; set; } // CNPJ/CPF
        public string? CompanyAddress { get; set; }
        public string? CompanyPhone { get; set; }
        public string? CompanyEmail { get; set; }

        // Assets (stored as URLs relative to wwwroot or absolute)
        public string? BannerUrl { get; set; }
        public string? CompanyLogoUrl { get; set; }
        public string? ReportLogoUrl { get; set; }
        public string? ReportTitle { get; set; }

        // Customization JSONs (optional simple storage)
        public string? DocumentTypesJson { get; set; }
        public string? ExtraConfigJson { get; set; }
    }
}


