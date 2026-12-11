using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ControleViagensAPI.Data;
using ControleViagensAPI.Models;
using ControleViagensAPI.Middleware;
using ControleViagensAPI.Attributes;

namespace ControleViagensAPI.Controllers
{
    [ApiController]
    [Route("api/permissions")]
    [Authorize]
    public class PermissionsController : ControllerBase
    {
        private readonly ApplicationDbContext _context;

        public PermissionsController(ApplicationDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        [RequirePermission("permissions:read")]
        public async Task<IActionResult> GetPermissions()
        {
            var permissions = await _context.Permissions.ToListAsync();
            return Ok(permissions);
        }

        [HttpGet("{id}")]
        [RequirePermission("permissions:read")]
        public async Task<IActionResult> GetPermission(int id)
        {
            var permission = await _context.Permissions.FindAsync(id);

            if (permission == null)
            {
                return NotFound();
            }

            return Ok(permission);
        }

        [HttpPost]
        [RequirePermission("permissions:create")]
        public async Task<IActionResult> CreatePermission([FromBody] Permission permission)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            // Verificar se já existe uma permissão com o mesmo nome
            var existingPermission = await _context.Permissions
                .FirstOrDefaultAsync(p => p.Name == permission.Name);

            if (existingPermission != null)
            {
                return BadRequest(new { message = "Já existe uma permissão com este nome" });
            }

            _context.Permissions.Add(permission);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetPermission), new { id = permission.Id }, permission);
        }

        [HttpPut("{id}")]
        [RequirePermission("permissions:update")]
        public async Task<IActionResult> UpdatePermission(int id, [FromBody] Permission permissionUpdate)
        {
            if (id != permissionUpdate.Id)
            {
                return BadRequest();
            }

            var permission = await _context.Permissions.FindAsync(id);
            if (permission == null)
            {
                return NotFound();
            }

            // Verificar se já existe outra permissão com o mesmo nome
            var existingPermission = await _context.Permissions
                .FirstOrDefaultAsync(p => p.Name == permissionUpdate.Name && p.Id != id);

            if (existingPermission != null)
            {
                return BadRequest(new { message = "Já existe outra permissão com este nome" });
            }

            permission.Name = permissionUpdate.Name;
            permission.Description = permissionUpdate.Description;
            permission.UpdatedAt = System.DateTime.UtcNow;

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!PermissionExists(id))
                {
                    return NotFound();
                }
                else
                {
                    throw;
                }
            }

            return NoContent();
        }

        [HttpDelete("{id}")]
        [RequirePermission("permissions:delete")]
        public async Task<IActionResult> DeletePermission(int id)
        {
            var permission = await _context.Permissions.FindAsync(id);
            if (permission == null)
            {
                return NotFound();
            }

            // Verificar se a permissão está sendo usada por algum papel
            var isUsedByRole = await _context.RolePermissions
                .AnyAsync(rp => rp.PermissionId == id);

            if (isUsedByRole)
            {
                return BadRequest(new { message = "Não é possível excluir uma permissão que está sendo usada por papéis" });
            }

            _context.Permissions.Remove(permission);
            await _context.SaveChangesAsync();

            return NoContent();
        }

        private bool PermissionExists(int id)
        {
            return _context.Permissions.Any(e => e.Id == id);
        }
    }
}