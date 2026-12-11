using System;

namespace ControleViagensAPI.Models
{
	public class AuditLog
	{
		public int Id { get; set; }
		public Guid TenantId { get; set; }
		public int? UserId { get; set; }
		public string? Username { get; set; }
		public string Action { get; set; } = string.Empty; // create, update, delete, login_success, login_failed
		public string TableName { get; set; } = string.Empty;
		public string? RecordId { get; set; }
		public string? ChangesJson { get; set; }
		public string? IpAddress { get; set; }
		public string? UserAgent { get; set; }
		public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
	}
}

