using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using System;
using System.Threading;
using System.Threading.Tasks;
using ControleViagensAPI.Data;

namespace ControleViagensAPI.Services
{
    public class AuditProcessingService : BackgroundService
    {
        private readonly IAuditQueue _auditQueue;
        private readonly IServiceProvider _serviceProvider;
        private readonly ILogger<AuditProcessingService> _logger;

        public AuditProcessingService(
            IAuditQueue auditQueue,
            IServiceProvider serviceProvider,
            ILogger<AuditProcessingService> logger)
        {
            _auditQueue = auditQueue;
            _serviceProvider = serviceProvider;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            _logger.LogInformation("AuditProcessingService iniciado e escutando logs...");

            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    var log = await _auditQueue.DequeueAsync(stoppingToken);

                    using (var scope = _serviceProvider.CreateScope())
                    {
                        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                        
                        if (log.CreatedAt == default)
                        {
                            log.CreatedAt = DateTime.UtcNow;
                        }

                        dbContext.AuditLogs.Add(log);
                        await dbContext.SaveChangesAsync(stoppingToken);
                    }
                }
                catch (OperationCanceledException)
                {
                    // Encerrando normal
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Erro ao gravar log de auditoria em segundo plano.");
                }
            }

            _logger.LogInformation("AuditProcessingService finalizado.");
        }
    }
}
