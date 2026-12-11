using System;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;

namespace ControleViagensAPI.Middleware
{
    public class TenantValidationMiddleware
    {
        private readonly RequestDelegate _next;
        public TenantValidationMiddleware(RequestDelegate next) => _next = next;

        public async Task Invoke(HttpContext context)
        {
            if (context.User?.Identity?.IsAuthenticated == true)
            {
                var tid = context.User.FindFirst("tenantId")?.Value;
                // Se não há tenantId no token, não bloquear - pode ser token legado
                if (!string.IsNullOrWhiteSpace(tid) && !Guid.TryParse(tid, out _))
                {
                    context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                    await context.Response.WriteAsync("Invalid tenant claim.");
                    return;
                }
            }

            await _next(context);
        }
    }
}
