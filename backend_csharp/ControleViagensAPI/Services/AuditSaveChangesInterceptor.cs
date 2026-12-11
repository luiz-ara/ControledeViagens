using System;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using ControleViagensAPI.Data;
using ControleViagensAPI.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace ControleViagensAPI.Services
{
	public class AuditSaveChangesInterceptor : SaveChangesInterceptor
	{
		private static readonly string[] SensitivePropertyMarkers =
		{
			"password",
			"token",
			"secret",
			"apikey",
			"api_key",
			"credential"
		};

		private readonly ITenantProvider _tenantProvider;
		private readonly IHttpContextAccessor _http;

		public AuditSaveChangesInterceptor(ITenantProvider tenantProvider, IHttpContextAccessor http)
		{
			_tenantProvider = tenantProvider;
			_http = http;
		}

		private static bool IsSensitiveProperty(string propertyName)
		{
			return SensitivePropertyMarkers.Any(marker =>
				propertyName.Contains(marker, StringComparison.OrdinalIgnoreCase));
		}

		private static object? SanitizeValue(string propertyName, object? value)
		{
			if (!IsSensitiveProperty(propertyName)) return value;
			return value == null ? null : "[REDACTED]";
		}

		public override ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
		{
			if (eventData.Context is ApplicationDbContext db)
			{
				var entries = db.ChangeTracker.Entries()
					.Where(e =>
						e.Entity is BaseEntity
						&& e.Entity is not RefreshToken
						&& (e.State == EntityState.Added || e.State == EntityState.Modified || e.State == EntityState.Deleted))
					.ToList();

				foreach (var entry in entries)
				{
					var table = entry.Metadata.GetTableName() ?? entry.Entity.GetType().Name;
					var key = entry.Properties.FirstOrDefault(p => p.Metadata.IsPrimaryKey())?.CurrentValue?.ToString();
					var action = entry.State == EntityState.Added ? "create" : entry.State == EntityState.Modified ? "update" : "delete";

					object? changes = null;
					if (entry.State == EntityState.Modified)
					{
						var diffs = entry.Properties
							.Where(p => p.IsModified)
							.ToDictionary(
								p => p.Metadata.Name,
								p => new
								{
									Old = SanitizeValue(p.Metadata.Name, p.OriginalValue),
									New = SanitizeValue(p.Metadata.Name, p.CurrentValue)
								});
						changes = diffs;
					}
					else if (entry.State == EntityState.Added)
					{
						changes = entry.Properties.ToDictionary(
							p => p.Metadata.Name,
							p => SanitizeValue(p.Metadata.Name, p.CurrentValue));
					}

					var userIdClaim = _http.HttpContext?.User?.Claims?.FirstOrDefault(c => c.Type == "id" || c.Type == "sub" || c.Type == System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
					int? userId = null; if (int.TryParse(userIdClaim, out var parsed)) userId = parsed;
					var username = _http.HttpContext?.User?.Identity?.Name ?? _http.HttpContext?.User?.Claims?.FirstOrDefault(c => c.Type == "username")?.Value;

					var ip = _http.HttpContext?.Connection?.RemoteIpAddress?.ToString();
					if (string.IsNullOrEmpty(ip) || ip == "::1" || ip == "127.0.0.1")
					{
						ip = _http.HttpContext?.Request?.Headers["X-Forwarded-For"].FirstOrDefault()?.Split(',').FirstOrDefault()?.Trim();
						if (string.IsNullOrEmpty(ip))
							ip = _http.HttpContext?.Request?.Headers["X-Real-IP"].FirstOrDefault();
						if (string.IsNullOrEmpty(ip))
							ip = _http.HttpContext?.Request?.Headers["CF-Connecting-IP"].FirstOrDefault();
					}

					var ua = _http.HttpContext?.Request?.Headers["User-Agent"].ToString();

					db.AuditLogs.Add(new AuditLog
					{
						TenantId = _tenantProvider.HasTenant ? _tenantProvider.CurrentTenantId : Guid.Empty,
						UserId = userId,
						Username = username,
						Action = action,
						TableName = table ?? string.Empty,
						RecordId = key,
						ChangesJson = changes != null ? JsonSerializer.Serialize(changes) : null,
						IpAddress = ip,
						UserAgent = ua,
						CreatedAt = DateTime.UtcNow
					});
				}
			}
			return base.SavingChangesAsync(eventData, result, cancellationToken);
		}
	}
}
