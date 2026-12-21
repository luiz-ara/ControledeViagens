using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using System;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using ControleViagensAPI.Data;
using ControleViagensAPI.Models;
using Microsoft.Extensions.Caching.Memory;

namespace ControleViagensAPI.Middleware
{
    public class AuthMiddleware
    {
        private readonly RequestDelegate _next;
        private readonly ILogger<AuthMiddleware> _logger;
        private readonly Microsoft.Extensions.Caching.Memory.IMemoryCache _cache;

        public AuthMiddleware(RequestDelegate next, ILogger<AuthMiddleware> logger, Microsoft.Extensions.Caching.Memory.IMemoryCache cache)
        {
            _next = next;
            _logger = logger;
            _cache = cache;
        }

        public async Task InvokeAsync(HttpContext context, ApplicationDbContext dbContext)
        {
            // Verifica se o endpoint é de autenticação (login/register), a rota raiz ou o swagger
            if (context.Request.Path.StartsWithSegments("/api/auth") || 
                context.Request.Path.Value == "/" || 
                context.Request.Path.StartsWithSegments("/swagger") ||
                context.Request.Path.StartsWithSegments("/api/swagger"))
            {
                _logger.LogInformation($"Bypass auth for path: {context.Request.Path}");
                await _next(context);
                return;
            }
            
            // Verifica se o usuário está autenticado
            if (context.User.Identity?.IsAuthenticated != true)
            {
                _logger.LogWarning($"User not authenticated for path: {context.Request.Path}");
                // Não retorna 401 aqui, deixa o pipeline de autenticação do ASP.NET Core lidar com isso
                await _next(context);
                return;
            }

            // Obtém o ID do usuário do token JWT
            var userIdClaim = context.User.FindFirst(ClaimTypes.NameIdentifier);
            if (userIdClaim == null)
            {
                await _next(context);
                return;
            }

            if (!int.TryParse(userIdClaim.Value, out int userId))
            {
                await _next(context);
                return;
            }

            try
            {
                var cacheKey = $"UserPerms_{userId}";
                if (!_cache.TryGetValue(cacheKey, out (User user, System.Collections.Generic.List<string> permissions) cachedData))
                {
                    var user = await dbContext.Users
                        .Include(u => u.Role)
                        .ThenInclude(r => r.RolePermissions)
                        .ThenInclude(rp => rp.Permission)
                        .FirstOrDefaultAsync(u => u.Id == userId);

                    if (user == null)
                    {
                        await _next(context);
                        return;
                    }

                    var permissions = user.Role.RolePermissions
                        .Select(rp => rp.Permission.Name)
                        .ToList();

                    if ((string.Equals(user.Role?.Name, "admin", StringComparison.OrdinalIgnoreCase) ||
                         string.Equals(user.Email, "luiz@admin.com", StringComparison.OrdinalIgnoreCase))
                        && !permissions.Contains("root:access"))
                    {
                        permissions.Add("root:access");
                    }

                    if (permissions.Contains("root:access"))
                    {
                        permissions = new System.Collections.Generic.List<string>
                        {
                            "users:view", "users:create", "users:edit", "users:delete",
                            "employees:read", "employees:read_all", "employees:read_own", "employees:create", "employees:update", "employees:delete",
                            "travels:read_all", "travels:read_own", "travels:create", "travels:update", "travels:delete", "travels:approve",
                            "reimbursements:pay",
                            "vehicles:read", "vehicles:create", "vehicles:update", "vehicles:delete",
                            "config:read", "config:update", "config:smtp",
                            "user:manage", "role:manage",
                            "roles:read", "roles:create", "roles:update", "roles:delete",
                            "permissions:read", "permissions:create", "permissions:update", "permissions:delete",
                            "reports:read", "reports:export", "dashboard:view",
                            "audit:read", "audit:export",
                            "root:access"
                        };
                    }

                    cachedData = (user, permissions);

                    var cacheEntryOptions = new Microsoft.Extensions.Caching.Memory.MemoryCacheEntryOptions()
                        .SetSlidingExpiration(TimeSpan.FromMinutes(5));

                    _cache.Set(cacheKey, cachedData, cacheEntryOptions);
                }

                var cachedUser = cachedData.user;
                var cachedPermissions = cachedData.permissions;

                context.Items["UserPermissions"] = cachedPermissions;
                
                var identity = context.User.Identity as ClaimsIdentity;
                if (identity != null)
                {
                    var oldPermClaim = identity.FindFirst("permissions");
                    if (oldPermClaim != null)
                        identity.RemoveClaim(oldPermClaim);
                    var permissionsJson = System.Text.Json.JsonSerializer.Serialize(cachedPermissions);
                    identity.AddClaim(new Claim("permissions", permissionsJson));
                    
                    _logger.LogDebug("User {UserId} permissions loaded from cache.", userId);
                }
                context.Items["User"] = cachedUser;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error retrieving user permissions");
            }

            await _next(context);
        }
    }
}