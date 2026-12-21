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

namespace ControleViagensAPI.Controllers
{
    [ApiController]
    [Route("api/employees")]
    [Authorize]
    public class EmployeesController : ControllerBase
    {
        private readonly ApplicationDbContext _context;

        public EmployeesController(ApplicationDbContext context)
        {
            _context = context;
        }

        private string[] GetPermissions()
        {
            var claim = User.FindFirst("permissions")?.Value ?? "[]";
            return System.Text.Json.JsonSerializer.Deserialize<string[]>(claim) ?? Array.Empty<string>();
        }

        private int GetCurrentUserId()
        {
            var claim = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier);
            return claim != null && int.TryParse(claim.Value, out var parsed) ? parsed : 0;
        }

        // Pode gerenciar cadastro de terceiros (supervisor, ativo, vínculo de usuário)
        private static bool CanManageEmployees(string[] permissions) =>
            permissions.Contains("root:access") || permissions.Contains("employees:update");

        [HttpGet]
        [RequirePermission("employees:read", "travels:create", "employees:read_own")]
        public async Task<IActionResult> GetEmployees()
        {
            // Descobrir permissões do usuário
            var permissionsClaim = User.FindFirst("permissions")?.Value ?? "[]";
            var permissions = System.Text.Json.JsonSerializer.Deserialize<string[]>(permissionsClaim) ?? new string[0];

            // Apenas quem possui employees:read_all pode ver todos os funcionários
            var canReadAllEmployees = permissions.Contains("employees:read_all");
            if (canReadAllEmployees)
            {
                var all = await _context.Employees
                    .Include(e => e.User)
                    .Select(e => new
                    {
                        e.Id,
                        e.Name,
                        e.Document,
                        e.BankName,
                        e.BankAgency,
                        e.BankAccount,
                        e.BankPixKey,
                        e.UserId,
                        User = new
                        {
                            e.User.Id,
                            e.User.Username,
                            e.User.Email
                        },
                        e.CreatedAt,
                        e.UpdatedAt,
                        e.IsActive,
                        e.IsSupervisor
                    })
                    .ToListAsync();
                return Ok(all);
            }

            // Caso contrário, retorna apenas o funcionário associado ao usuário logado
            var userIdClaim = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier);
            var userId = userIdClaim != null && int.TryParse(userIdClaim.Value, out var parsedUserId) ? parsedUserId : 0;

            var me = await _context.Employees
                .Include(e => e.User)
                .Where(e => e.UserId == userId)
                .Select(e => new
                {
                    e.Id,
                    e.Name,
                    e.Document,
                    e.BankName,
                    e.BankAgency,
                    e.BankAccount,
                    e.BankPixKey,
                    e.UserId,
                    User = new
                    {
                        e.User.Id,
                        e.User.Username,
                        e.User.Email
                    },
                    e.CreatedAt,
                    e.UpdatedAt,
                    e.IsActive,
                    e.IsSupervisor
                })
                .ToListAsync();

            return Ok(me);
        }

        [HttpGet("by-user/{userId}")]
        [RequirePermission("employees:read", "employees:read_own", "employees:read_all")]
        public async Task<IActionResult> GetEmployeeByUser(int userId)
        {
            var permissionsClaim = User.FindFirst("permissions")?.Value ?? "[]";
            var permissions = System.Text.Json.JsonSerializer.Deserialize<string[]>(permissionsClaim) ?? Array.Empty<string>();
            var canReadAll = permissions.Contains("employees:read_all");
            if (!canReadAll)
            {
                var userIdClaim = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier);
                var currentUserId = userIdClaim != null && int.TryParse(userIdClaim.Value, out var parsed) ? parsed : 0;
                if (currentUserId != userId)
                {
                    return Forbid();
                }
            }

            var employee = await _context.Employees
                .Include(e => e.User)
                .FirstOrDefaultAsync(e => e.UserId == userId);

            if (employee == null)
            {
                return NotFound();
            }

            return Ok(new
            {
                employee.Id,
                employee.Name,
                employee.Document,
                employee.BankName,
                employee.BankAgency,
                employee.BankAccount,
                employee.BankPixKey,
                employee.UserId,
                employee.IsActive,
                employee.CreatedAt,
                employee.UpdatedAt
            });
        }

        [HttpPatch("{id}/toggle-active")]
        [RequirePermission("employees:update")]
        public async Task<IActionResult> ToggleActive(int id)
        {
            var employee = await _context.Employees.FindAsync(id);
            if (employee == null) return NotFound();
            employee.IsActive = !employee.IsActive;
            employee.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
            return Ok(new { id = employee.Id, isActive = employee.IsActive });
        }

        [HttpGet("{id}")]
        [RequirePermission("employees:read")]
        public async Task<IActionResult> GetEmployee(int id)
        {
            var employee = await _context.Employees
                .Include(e => e.User)
                .FirstOrDefaultAsync(e => e.Id == id);

            if (employee == null)
            {
                return NotFound();
            }

            // SEGURANÇA: dados pessoais/bancários só do próprio cadastro, salvo read_all/gestão
            var perms = GetPermissions();
            if (!perms.Contains("employees:read_all") && !CanManageEmployees(perms) && employee.UserId != GetCurrentUserId())
            {
                return StatusCode(403, new { message = "Você só pode visualizar o seu próprio cadastro." });
            }

            var result = new
            {
                employee.Id,
                employee.Name,
                employee.Document,
                employee.BankName,
                employee.BankAgency,
                employee.BankAccount,
                employee.BankPixKey,
                employee.UserId,
                User = new
                {
                    employee.User.Id,
                    employee.User.Username,
                    employee.User.Email
                },
                employee.CreatedAt,
                employee.UpdatedAt,
                employee.IsActive,
                employee.IsSupervisor
            };

            return Ok(result);
        }

        [HttpPost]
        [RequirePermission("employees:create")]
        public async Task<IActionResult> CreateEmployee([FromBody] EmployeeCreateDTO employeeDto)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            // SEGURANÇA: sem employees:update, só pode cadastrar a si mesmo, ativo e sem supervisão
            var createPerms = GetPermissions();
            if (!CanManageEmployees(createPerms))
            {
                if (employeeDto.UserId != GetCurrentUserId())
                {
                    return StatusCode(403, new { message = "Você só pode cadastrar o funcionário vinculado ao seu próprio usuário." });
                }
                employeeDto.IsSupervisor = false;
                employeeDto.IsActive = true;
            }

            // Verificar se o usuário existe
            var user = await _context.Users.FindAsync(employeeDto.UserId);
            if (user == null)
            {
                return BadRequest(new { message = "Usuário não encontrado" });
            }

            // Verificar se o usuário já está associado a um funcionário
            var existingEmployee = await _context.Employees
                .FirstOrDefaultAsync(e => e.UserId == employeeDto.UserId);

            if (existingEmployee != null)
            {
                return BadRequest(new { message = "Este usuário já está vinculado a um funcionário. Cada usuário pode ter apenas um funcionário associado." });
            }

            // Criar a entidade Employee a partir do DTO
            var employee = new Employee
            {
                Name = employeeDto.Name,
                Document = employeeDto.Document,
                BankName = employeeDto.BankName,
                BankAgency = employeeDto.BankAgency,
                BankAccount = employeeDto.BankAccount,
                BankPixKey = employeeDto.BankPixKey,
                UserId = employeeDto.UserId,
                IsActive = employeeDto.IsActive,
                IsSupervisor = employeeDto.IsSupervisor,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };

            _context.Employees.Add(employee);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetEmployee), new { id = employee.Id }, employee);
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateEmployee(int id, [FromBody] EmployeeUpdateDTO employeeUpdate)
        {
            if (id != employeeUpdate.Id)
            {
                return BadRequest();
            }

            var employee = await _context.Employees.FindAsync(id);
            if (employee == null)
            {
                return NotFound();
            }

            var canUpdateAny = CanManageEmployees(GetPermissions());
            if (!canUpdateAny)
            {
                if (GetCurrentUserId() != employee.UserId)
                {
                    return StatusCode(403, new { message = "Você só pode editar o seu próprio cadastro." });
                }
                // SEGURANÇA: o próprio funcionário não altera vínculo, situação nem supervisão
                employeeUpdate.UserId = employee.UserId;
                employeeUpdate.IsActive = employee.IsActive;
                employeeUpdate.IsSupervisor = employee.IsSupervisor;
            }

            // Garantir relação 1:1 entre User e Employee
            if (employeeUpdate.UserId != employee.UserId)
            {
                var otherWithSameUser = await _context.Employees
                    .FirstOrDefaultAsync(e => e.UserId == employeeUpdate.UserId && e.Id != id);
                if (otherWithSameUser != null)
                {
                    return BadRequest(new { message = "Este usuário já está vinculado a outro funcionário. Cada usuário pode ter apenas um funcionário associado." });
                }
            }

            employee.Name = employeeUpdate.Name;
            employee.Document = employeeUpdate.Document;
            employee.BankName = employeeUpdate.BankName;
            employee.BankAgency = employeeUpdate.BankAgency;
            employee.BankAccount = employeeUpdate.BankAccount;
            employee.BankPixKey = employeeUpdate.BankPixKey;
            employee.UserId = employeeUpdate.UserId;
            employee.IsActive = employeeUpdate.IsActive;
            employee.IsSupervisor = employeeUpdate.IsSupervisor;
            employee.UpdatedAt = System.DateTime.UtcNow;

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!EmployeeExists(id))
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
        [RequirePermission("employees:delete")]
        public async Task<IActionResult> DeleteEmployee(int id)
        {
            var employee = await _context.Employees.FindAsync(id);
            if (employee == null)
            {
                return NotFound();
            }

            // Verificar se o funcionário tem viagens associadas
            var hasRelatedTravels = await _context.Travels
                .AnyAsync(t => t.EmployeeId == id);

            if (hasRelatedTravels)
            {
                return BadRequest(new { message = "Não é possível excluir um funcionário que possui viagens associadas" });
            }

            _context.Employees.Remove(employee);
            await _context.SaveChangesAsync();

            return NoContent();
        }

        private bool EmployeeExists(int id)
        {
            return _context.Employees.Any(e => e.Id == id);
        }
    }
}