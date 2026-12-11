using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ControleViagensAPI.Data;
using ControleViagensAPI.Models;
using ControleViagensAPI.Models.DTOs;
using ControleViagensAPI.Middleware;
using ControleViagensAPI.Attributes;
using Microsoft.Extensions.Caching.Memory;

namespace ControleViagensAPI.Controllers
{
    [ApiController]
    [Route("api/roles")]
    [Authorize]
    public class RolesController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly Microsoft.Extensions.Caching.Memory.IMemoryCache _cache;

        public RolesController(ApplicationDbContext context, Microsoft.Extensions.Caching.Memory.IMemoryCache cache)
        {
            _context = context;
            _cache = cache;
        }

        [HttpGet]
        [RequirePermission("roles:read", "role:manage")]
        public async Task<IActionResult> GetRoles()
        {
            var roles = await _context.Roles
                .Include(r => r.RolePermissions)
                .ThenInclude(rp => rp.Permission)
                .Select(r => new
                {
                    r.Id,
                    r.Name,
                    r.Description,
                    Permissions = r.RolePermissions.Select(rp => new
                    {
                        rp.Permission.Id,
                        rp.Permission.Name,
                        rp.Permission.Description
                    }).ToList(),
                    r.CreatedAt,
                    r.UpdatedAt
                })
                .ToListAsync();

            return Ok(roles);
        }

        [HttpGet("{id}")]
        [RequirePermission("roles:read", "role:manage")]
        public async Task<IActionResult> GetRole(int id)
        {
            var role = await _context.Roles
                .Include(r => r.RolePermissions)
                .ThenInclude(rp => rp.Permission)
                .FirstOrDefaultAsync(r => r.Id == id);

            if (role == null)
            {
                return NotFound();
            }

            var result = new
            {
                role.Id,
                role.Name,
                role.Description,
                Permissions = role.RolePermissions.Select(rp => new
                {
                    rp.Permission.Id,
                    rp.Permission.Name,
                    rp.Permission.Description
                }).ToList(),
                role.CreatedAt,
                role.UpdatedAt
            };

            return Ok(result);
        }

        public class CreateRoleDto
        {
            public string Name { get; set; } = string.Empty;
            public string? Description { get; set; }
        }

        [HttpPost]
        [RequirePermission("roles:create", "role:manage", "root:access")]
        public async Task<IActionResult> CreateRole([FromBody] CreateRoleDto dto)
        {
            if (dto == null || string.IsNullOrWhiteSpace(dto.Name))
            {
                return BadRequest(new { message = "Nome do grupo é obrigatório" });
            }
            if (dto.Name.Length > 50)
            {
                return BadRequest(new { message = "Nome do grupo deve ter no máximo 50 caracteres" });
            }

            var role = new Role
            {
                Name = dto.Name.Trim(),
                Description = dto.Description?.Trim() ?? string.Empty
            };

            _context.Roles.Add(role);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetRole), new { id = role.Id }, new { role.Id, role.Name, role.Description });
        }

        public class UpdateRoleDto
        {
            public string Name { get; set; } = string.Empty;
            public string? Description { get; set; }
        }

        [HttpPut("{id}")]
        [RequirePermission("roles:update", "role:manage")]
        public async Task<IActionResult> UpdateRole(int id, [FromBody] UpdateRoleDto dto)
        {
            var role = await _context.Roles.FindAsync(id);
            if (role == null)
            {
                return NotFound();
            }

            if (!string.IsNullOrWhiteSpace(dto.Name))
            {
                if (dto.Name.Length > 50)
                {
                    return BadRequest(new { message = "Nome do grupo deve ter no máximo 50 caracteres" });
                }
                role.Name = dto.Name.Trim();
            }
            if (dto.Description != null)
            {
                role.Description = dto.Description.Trim();
            }
            role.UpdatedAt = System.DateTime.UtcNow;

            await _context.SaveChangesAsync();

            return NoContent();
        }

        [HttpDelete("{id}")]
        [RequirePermission("roles:delete", "role:manage", "root:access")]
        public async Task<IActionResult> DeleteRole(int id)
        {
            var role = await _context.Roles.FindAsync(id);
            if (role == null)
            {
                return NotFound();
            }

            // Verificar se existem usuários com este papel
            var usersWithRole = await _context.Users.AnyAsync(u => u.RoleId == id);
            if (usersWithRole)
            {
                return BadRequest(new { message = "Não é possível excluir um papel que está sendo usado por usuários" });
            }

            _context.Roles.Remove(role);
            await _context.SaveChangesAsync();

            return NoContent();
        }

        [HttpGet("permissions")]
        [RequirePermission("role:manage", "users:view")]
        public async Task<IActionResult> GetPermissions()
        {
            try
            {
                // Retornar todas as permissões do banco
                var permissions = await _context.Permissions
                    .Select(p => new { id = p.Id, name = p.Name, description = p.Description })
                    .OrderBy(p => p.name)
                    .ToListAsync();

                return Ok(permissions);
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = "Erro interno do servidor", error = ex.Message, stackTrace = ex.StackTrace });
            }
        }

        [HttpPost("{roleId}/permissions")]
        [HttpPut("{roleId}/permissions")]
        [RequirePermission("roles:update", "role:manage", "users:view")]
        public async Task<IActionResult> AddPermissionToRole(int roleId, [FromBody] PermissionUpdateDTO permissionUpdate)
        {
            var role = await _context.Roles
                .Include(r => r.RolePermissions)
                .FirstOrDefaultAsync(r => r.Id == roleId);

            if (role == null)
            {
                return NotFound(new { message = "Papel não encontrado" });
            }

            var permissionIds = permissionUpdate.PermissionIds;

            // Verificar se todas as permissões existem
            var permissions = await _context.Permissions
                .Where(p => permissionIds.Contains(p.Id))
                .ToListAsync();

            if (permissions.Count != permissionIds.Length)
            {
                return BadRequest(new { message = "Uma ou mais permissões não existem" });
            }

            // Remover permissões existentes
            var existingPermissions = role.RolePermissions.ToList();
            foreach (var rp in existingPermissions)
            {
                _context.RolePermissions.Remove(rp);
            }

            // Adicionar novas permissões
            foreach (var permissionId in permissionIds)
            {
                role.RolePermissions.Add(new RolePermission
                {
                    RoleId = roleId,
                    PermissionId = permissionId
                });
            }

            role.UpdatedAt = System.DateTime.UtcNow;
            await _context.SaveChangesAsync();

            // Invalida o cache de todos os usuários com este papel
            var affectedUserIds = await _context.Users.Where(u => u.RoleId == roleId).Select(u => u.Id).ToListAsync();
            foreach (var uId in affectedUserIds)
            {
                _cache.Remove($"UserPerms_{uId}");
            }

            return NoContent();
        }

        private bool RoleExists(int id)
        {
            return _context.Roles.Any(e => e.Id == id);
        }
    }
}