using System.Threading.Channels;
using System.Threading.Tasks;
using ControleViagensAPI.Models;

namespace ControleViagensAPI.Services
{
    public interface IAuditQueue
    {
        void QueueAuditLog(AuditLog log);
        ValueTask<AuditLog> DequeueAsync(System.Threading.CancellationToken cancellationToken);
    }

    public class AuditQueue : IAuditQueue
    {
        private readonly Channel<AuditLog> _queue;

        public AuditQueue()
        {
            var options = new UnboundedChannelOptions
            {
                SingleReader = true,
                SingleWriter = false
            };
            _queue = Channel.CreateUnbounded<AuditLog>(options);
        }

        public void QueueAuditLog(AuditLog log)
        {
            if (log == null) return;
            _queue.Writer.TryWrite(log);
        }

        public async ValueTask<AuditLog> DequeueAsync(System.Threading.CancellationToken cancellationToken)
        {
            return await _queue.Reader.ReadAsync(cancellationToken);
        }
    }
}
