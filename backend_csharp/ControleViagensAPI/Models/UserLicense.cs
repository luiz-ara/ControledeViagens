using System;

namespace ControleViagensAPI.Models
{
    public class UserLicense : BaseEntity
    {
        public Guid GuidId { get; set; } = Guid.NewGuid();
        public int UserId { get; set; }
        public string LicenseKey { get; set; } = string.Empty;
        public bool IsActive { get; set; } = true;
        public new DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime ExpiresAt { get; set; } = DateTime.UtcNow.AddYears(1);
        public User User { get; set; } = null!;
    }
}
