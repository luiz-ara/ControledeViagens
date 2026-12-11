using System;
using Microsoft.AspNetCore.Http;
using System.Security.Claims;

namespace ControleViagensAPI.Services
{
    public interface ITenantProvider
    {
        Guid CurrentTenantId { get; }
        bool HasTenant { get; }
    }

    public class TenantProvider : ITenantProvider
    {
        private readonly IHttpContextAccessor _http;
        public TenantProvider(IHttpContextAccessor http) => _http = http;

        public bool HasTenant => _http.HttpContext?.User?.HasClaim(c => c.Type == "tenantId") == true;

        public Guid CurrentTenantId
        {
            get
            {
                var tid = _http.HttpContext?.User?.FindFirst("tenantId")?.Value;
                return Guid.TryParse(tid, out var g) ? g : Guid.Empty;
            }
        }
    }
}
