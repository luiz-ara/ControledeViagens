using System;
using System.Threading;
using System.Threading.Tasks;
using ControleViagensAPI.Data;
using Microsoft.EntityFrameworkCore;

namespace ControleViagensAPI.Services
{
	public class AuditRetentionService : BackgroundService
	{
		private readonly IServiceProvider _services;
		private readonly IConfiguration _config;

		public AuditRetentionService(IServiceProvider services, IConfiguration config)
		{
			_services = services;
			_config = config;
		}

		protected override async Task ExecuteAsync(CancellationToken stoppingToken)
		{
			// Executa uma vez por dia
			while (!stoppingToken.IsCancellationRequested)
			{
				try
				{
					using var scope = _services.CreateScope();
					var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
					var days = _config.GetValue<int?>("Audit:RetentionDays") ?? 180;
					var cutoff = DateTime.UtcNow.AddDays(-days);
					await db.Database.ExecuteSqlRawAsync("DELETE FROM `AuditLogs` WHERE `CreatedAt` < {0}", cutoff);
				}
				catch { }

				await Task.Delay(TimeSpan.FromDays(1), stoppingToken);
			}
		}
	}
}

