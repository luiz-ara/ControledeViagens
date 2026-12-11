using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Logging;
using System;
using System.Collections.Generic;
using System.Linq;

namespace ControleViagensAPI.Attributes
{
    [AttributeUsage(AttributeTargets.Method | AttributeTargets.Class, AllowMultiple = false)]
    public class RequirePermissionAttribute : TypeFilterAttribute
    {
        public RequirePermissionAttribute(string permission) : base(typeof(RequirePermissionFilter))
        {
            Arguments = new object[] { new string[] { permission } };
        }
        
        public RequirePermissionAttribute(string permission1, string permission2) : base(typeof(RequirePermissionFilter))
        {
            Arguments = new object[] { new string[] { permission1, permission2 } };
        }
        
        public RequirePermissionAttribute(string permission1, string permission2, string permission3) : base(typeof(RequirePermissionFilter))
        {
            Arguments = new object[] { new string[] { permission1, permission2, permission3 } };
        }
    }

    public class RequirePermissionFilter : IAuthorizationFilter
    {
        private readonly string[] _permissions;

        public RequirePermissionFilter(string[] permissions)
        {
            _permissions = permissions;
        }

        public void OnAuthorization(AuthorizationFilterContext context)
        {
            // Verificar se o usuário está autenticado
            if (context.HttpContext.User?.Identity?.IsAuthenticated != true)
            {
                context.Result = new UnauthorizedResult();
                return;
            }

            // Obter as permissões do usuário do contexto
            var permissions = context.HttpContext.Items["UserPermissions"] as List<string>;

            // Log para debug
            var logger = context.HttpContext.RequestServices.GetService<ILogger<RequirePermissionFilter>>();
            logger?.LogDebug("Checking permissions {Permissions} for user. User permissions: {UserPermissions}", 
                string.Join(", ", _permissions), permissions != null ? string.Join(", ", permissions) : "null");

            // Verificar se o usuário tem root:access ou pelo menos uma das permissões necessárias
            if (permissions == null || (!permissions.Contains("root:access") && !_permissions.Any(perm => permissions.Contains(perm))))
            {
                logger?.LogWarning("User does not have any of the required permissions {Permissions}", string.Join(", ", _permissions));
                context.Result = new ForbidResult();
                return;
            }
        }
    }
}