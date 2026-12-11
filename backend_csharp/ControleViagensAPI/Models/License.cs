using System;

namespace ControleViagensAPI.Models
{
    public class License : BaseEntity
    {
        public string LicenseKey { get; set; } = string.Empty;
        public DateTime ExpirationDate { get; set; }
        public int? MaxUsers { get; set; }
        public bool IsActive { get; set; } = true;
    }
}
