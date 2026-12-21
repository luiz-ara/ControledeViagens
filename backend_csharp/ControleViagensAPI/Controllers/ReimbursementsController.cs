using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Text.Json;
using System.Threading.Tasks;
using ControleViagensAPI.Attributes;
using ControleViagensAPI.Data;
using ControleViagensAPI.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ControleViagensAPI.Controllers
{
    [ApiController]
    [Route("api/reimbursements")]
    [Authorize]
    public class ReimbursementsController : ControllerBase
    {
        private readonly ApplicationDbContext _context;

        public ReimbursementsController(ApplicationDbContext context)
        {
            _context = context;
        }

        public class ReimbursementUpsertDto
        {
            public int? EmployeeId { get; set; }
            public int? TravelId { get; set; }
            public DateTime Date { get; set; }
            public decimal Amount { get; set; }
            public string Description { get; set; } = string.Empty;
            public string? Status { get; set; }
        }

        public class ReimbursementStatusDto
        {
            public string Status { get; set; } = "pending";
        }

        // Quitar/reabrir reembolso: admin ou reimbursements:pay
        private static bool CanPayReimbursements(string[] permissions) =>
            permissions.Contains("root:access") || permissions.Contains("reimbursements:pay");

        private (int UserId, string[] Permissions, bool CanViewAll) GetCurrentUserContext()
        {
            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
            var userId = userIdClaim != null && int.TryParse(userIdClaim.Value, out var parsed) ? parsed : 0;
            var permissionsClaim = User.FindFirst("permissions")?.Value ?? "[]";
            var permissions = JsonSerializer.Deserialize<string[]>(permissionsClaim) ?? Array.Empty<string>();
            var canViewAll = permissions.Contains("root:access") || permissions.Contains("travels:read_all");
            return (userId, permissions, canViewAll);
        }

        private string GetClientIpAddress()
        {
            var forwarded = Request.Headers["X-Forwarded-For"].FirstOrDefault();
            if (!string.IsNullOrWhiteSpace(forwarded))
                return forwarded.Split(',')[0].Trim();
            return HttpContext.Connection.RemoteIpAddress?.ToString() ?? string.Empty;
        }

        [HttpGet]
        [RequirePermission("travels:read_all", "travels:read_own")]
        public async Task<IActionResult> GetReimbursements(
            [FromQuery] int? employeeId = null,
            [FromQuery] int? travelId = null,
            [FromQuery] string? start = null,
            [FromQuery] string? end = null,
            [FromQuery] string? status = null)
        {
            try
            {
                var (userId, _, canViewAll) = GetCurrentUserContext();

                var query = _context.EmployeeReimbursements
                    .Include(r => r.Employee)
                    .Include(r => r.Travel)
                    .AsQueryable();

                if (!canViewAll)
                {
                    var employee = await _context.Employees.FirstOrDefaultAsync(e => e.UserId == userId);
                    if (employee == null)
                    {
                        return Ok(new
                        {
                            items = Array.Empty<object>(),
                            totalPendingAmount = 0m,
                            totalPaidAmount = 0m,
                            totalCount = 0
                        });
                    }
                    query = query.Where(r => r.EmployeeId == employee.Id);
                }
                else if (employeeId.HasValue)
                {
                    query = query.Where(r => r.EmployeeId == employeeId.Value);
                }

                if (travelId.HasValue)
                {
                    query = query.Where(r => r.TravelId == travelId.Value);
                }

                if (!string.IsNullOrWhiteSpace(start) && DateTime.TryParse(start, out var startDate))
                {
                    query = query.Where(r => r.Date.Date >= startDate.Date);
                }

                if (!string.IsNullOrWhiteSpace(end) && DateTime.TryParse(end, out var endDate))
                {
                    query = query.Where(r => r.Date.Date <= endDate.Date);
                }

                if (!string.IsNullOrWhiteSpace(status))
                {
                    var normalizedStatus = status.Trim().ToLowerInvariant();
                    query = query.Where(r => r.Status == normalizedStatus);
                }

                var list = await query
                    .OrderByDescending(r => r.Date)
                    .ThenByDescending(r => r.Id)
                    .ToListAsync();

                var totalPendingAmount = list.Where(r => r.Status == "pending").Sum(r => r.Amount);
                var totalPaidAmount = list.Where(r => r.Status == "paid").Sum(r => r.Amount);

                var items = list.Select(r => new
                {
                    id = r.Id,
                    employeeId = r.EmployeeId,
                    employeeName = r.Employee?.Name ?? "N/A",
                    travelId = r.TravelId,
                    travelDestination = r.Travel?.Destination,
                    date = r.Date.ToString("yyyy-MM-dd"),
                    amount = r.Amount,
                    description = r.Description,
                    status = r.Status,
                    createdAt = r.CreatedAt,
                    updatedAt = r.UpdatedAt
                }).ToList();

                return Ok(new
                {
                    items,
                    totalPendingAmount,
                    totalPaidAmount,
                    totalCount = items.Count
                });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = $"Erro ao carregar reembolsos: {ex.Message}" });
            }
        }

        [HttpPost]
        [RequirePermission("travels:create", "travels:update")]
        public async Task<IActionResult> CreateReimbursement([FromBody] ReimbursementUpsertDto dto)
        {
            if (dto.Amount <= 0)
                return BadRequest(new { message = "O valor do reembolso deve ser maior que zero." });

            if (string.IsNullOrWhiteSpace(dto.Description))
                return BadRequest(new { message = "Informe a descrição do reembolso." });

            var (userId, permissions, canViewAll) = GetCurrentUserContext();
            var canSelectAnyEmployee = canViewAll || permissions.Contains("employees:read_all");

            int resolvedEmployeeId;
            Travel? linkedTravel = null;

            if (dto.TravelId.HasValue)
            {
                linkedTravel = await _context.Travels.FirstOrDefaultAsync(t => t.Id == dto.TravelId.Value);
                if (linkedTravel == null)
                    return BadRequest(new { message = "Viagem vinculada não encontrada." });
            }

            if (!canSelectAnyEmployee)
            {
                var ownEmp = await _context.Employees.FirstOrDefaultAsync(e => e.UserId == userId);
                if (ownEmp == null)
                    return StatusCode(403, new { message = "Usuário não possui funcionário associado." });
                if (linkedTravel != null && linkedTravel.EmployeeId != ownEmp.Id)
                    return StatusCode(403, new { message = "Você só pode lançar reembolsos para suas próprias viagens." });
                resolvedEmployeeId = ownEmp.Id;
            }
            else
            {
                if (dto.EmployeeId.HasValue && dto.EmployeeId.Value > 0)
                {
                    resolvedEmployeeId = dto.EmployeeId.Value;
                }
                else if (linkedTravel != null)
                {
                    resolvedEmployeeId = linkedTravel.EmployeeId;
                }
                else
                {
                    var ownEmp = await _context.Employees.FirstOrDefaultAsync(e => e.UserId == userId);
                    if (ownEmp == null)
                        return BadRequest(new { message = "Selecione um funcionário para o reembolso." });
                    resolvedEmployeeId = ownEmp.Id;
                }

                var empExists = await _context.Employees.AnyAsync(e => e.Id == resolvedEmployeeId);
                if (!empExists)
                    return BadRequest(new { message = "Funcionário não encontrado." });
            }

            var normalizedStatus = string.Equals(dto.Status, "paid", StringComparison.OrdinalIgnoreCase)
                && CanPayReimbursements(GetCurrentUserContext().Permissions)
                ? "paid"
                : "pending";

            var entity = new EmployeeReimbursement
            {
                EmployeeId = resolvedEmployeeId,
                TravelId = dto.TravelId,
                Date = dto.Date == default ? DateTime.UtcNow.Date : dto.Date.Date,
                Amount = dto.Amount,
                Description = dto.Description.Trim(),
                Status = normalizedStatus
            };

            _context.EmployeeReimbursements.Add(entity);
            await _context.SaveChangesAsync();

            try
            {
                _context.AuditLogs.Add(new AuditLog
                {
                    TenantId = entity.TenantId,
                    UserId = userId > 0 ? userId : null,
                    Username = User.Identity?.Name,
                    Action = "reimbursement_create",
                    TableName = "EmployeeReimbursements",
                    RecordId = entity.Id.ToString(),
                    IpAddress = GetClientIpAddress(),
                    CreatedAt = DateTime.UtcNow
                });
                await _context.SaveChangesAsync();
            }
            catch { }

            var employeeName = await _context.Employees
                .Where(e => e.Id == entity.EmployeeId)
                .Select(e => e.Name)
                .FirstOrDefaultAsync() ?? "N/A";

            return Ok(new
            {
                id = entity.Id,
                employeeId = entity.EmployeeId,
                employeeName,
                travelId = entity.TravelId,
                travelDestination = linkedTravel?.Destination,
                date = entity.Date.ToString("yyyy-MM-dd"),
                amount = entity.Amount,
                description = entity.Description,
                status = entity.Status,
                createdAt = entity.CreatedAt,
                updatedAt = entity.UpdatedAt
            });
        }

        [HttpPut("{id}")]
        [RequirePermission("travels:update")]
        public async Task<IActionResult> UpdateReimbursement(int id, [FromBody] ReimbursementUpsertDto dto)
        {
            if (dto.Amount <= 0)
                return BadRequest(new { message = "O valor do reembolso deve ser maior que zero." });

            if (string.IsNullOrWhiteSpace(dto.Description))
                return BadRequest(new { message = "Informe a descrição do reembolso." });

            var entity = await _context.EmployeeReimbursements.FirstOrDefaultAsync(r => r.Id == id);
            if (entity == null)
                return NotFound(new { message = "Reembolso não encontrado." });

            var (userId, _, canViewAll) = GetCurrentUserContext();
            if (!canViewAll)
            {
                var ownEmp = await _context.Employees.FirstOrDefaultAsync(e => e.UserId == userId);
                if (ownEmp == null || entity.EmployeeId != ownEmp.Id)
                    return StatusCode(403, new { message = "Você só pode alterar seus próprios lançamentos de reembolso." });
            }

            if (dto.TravelId.HasValue)
            {
                var travelExists = await _context.Travels.AnyAsync(t => t.Id == dto.TravelId.Value);
                if (!travelExists)
                    return BadRequest(new { message = "Viagem vinculada não encontrada." });
            }

            entity.Date = dto.Date == default ? entity.Date : dto.Date.Date;
            entity.Amount = dto.Amount;
            entity.Description = dto.Description.Trim();
            entity.TravelId = dto.TravelId;
            if (!string.IsNullOrWhiteSpace(dto.Status) && CanPayReimbursements(GetCurrentUserContext().Permissions))
            {
                entity.Status = string.Equals(dto.Status, "paid", StringComparison.OrdinalIgnoreCase)
                    ? "paid"
                    : "pending";
            }

            await _context.SaveChangesAsync();

            try
            {
                _context.AuditLogs.Add(new AuditLog
                {
                    TenantId = entity.TenantId,
                    UserId = userId > 0 ? userId : null,
                    Username = User.Identity?.Name,
                    Action = "reimbursement_update",
                    TableName = "EmployeeReimbursements",
                    RecordId = entity.Id.ToString(),
                    IpAddress = GetClientIpAddress(),
                    CreatedAt = DateTime.UtcNow
                });
                await _context.SaveChangesAsync();
            }
            catch { }

            return Ok(new { message = "Reembolso atualizado com sucesso." });
        }

        [HttpPatch("{id}/status")]
        [RequirePermission("reimbursements:pay")]
        public async Task<IActionResult> UpdateReimbursementStatus(int id, [FromBody] ReimbursementStatusDto dto)
        {
            var entity = await _context.EmployeeReimbursements.FirstOrDefaultAsync(r => r.Id == id);
            if (entity == null)
                return NotFound(new { message = "Reembolso não encontrado." });

            var (userId, _, canViewAll) = GetCurrentUserContext();
            if (!canViewAll)
            {
                var ownEmp = await _context.Employees.FirstOrDefaultAsync(e => e.UserId == userId);
                if (ownEmp == null || entity.EmployeeId != ownEmp.Id)
                    return StatusCode(403, new { message = "Você só pode alterar seus próprios lançamentos de reembolso." });
            }

            var normalized = string.Equals(dto.Status, "paid", StringComparison.OrdinalIgnoreCase)
                ? "paid"
                : "pending";
            entity.Status = normalized;

            await _context.SaveChangesAsync();

            return Ok(new { id = entity.Id, status = entity.Status });
        }

        [HttpDelete("{id}")]
        [RequirePermission("travels:delete", "travels:update")]
        public async Task<IActionResult> DeleteReimbursement(int id)
        {
            var entity = await _context.EmployeeReimbursements.FirstOrDefaultAsync(r => r.Id == id);
            if (entity == null)
                return NotFound(new { message = "Reembolso não encontrado." });

            var (userId, _, canViewAll) = GetCurrentUserContext();
            if (!canViewAll)
            {
                var ownEmp = await _context.Employees.FirstOrDefaultAsync(e => e.UserId == userId);
                if (ownEmp == null || entity.EmployeeId != ownEmp.Id)
                    return StatusCode(403, new { message = "Você só pode excluir seus próprios lançamentos de reembolso." });
            }

            _context.EmployeeReimbursements.Remove(entity);
            await _context.SaveChangesAsync();

            try
            {
                _context.AuditLogs.Add(new AuditLog
                {
                    TenantId = entity.TenantId,
                    UserId = userId > 0 ? userId : null,
                    Username = User.Identity?.Name,
                    Action = "reimbursement_delete",
                    TableName = "EmployeeReimbursements",
                    RecordId = entity.Id.ToString(),
                    IpAddress = GetClientIpAddress(),
                    CreatedAt = DateTime.UtcNow
                });
                await _context.SaveChangesAsync();
            }
            catch { }

            return NoContent();
        }
    }
}
