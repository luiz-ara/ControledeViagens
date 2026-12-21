using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ControleViagensAPI.Data;
using ControleViagensAPI.Models;
using ControleViagensAPI.Middleware;
using System.Text.Json;
using ControleViagensAPI.Attributes;
using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using ControleViagensAPI.Services;

namespace ControleViagensAPI.Controllers
{
    [ApiController]
    [Route("api/travels")]
    [Authorize]
    public class TravelsController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly IEmailService _emailService;
        private readonly ILogger<TravelsController> _logger;

        public TravelsController(ApplicationDbContext context, IEmailService emailService, ILogger<TravelsController> logger)
        {
            _context = context;
            _emailService = emailService;
            _logger = logger;
        }

        private class SimpleExpense
        {
            public DateTime Date { get; set; }
            public string Description { get; set; } = string.Empty;
            public decimal Amount { get; set; }
            public string DocumentType { get; set; } = "Outros";
            public bool HasAttachment { get; set; }
        }

        private List<SimpleExpense> ParseExpenses(string? expensesJson)
        {
            var list = new List<SimpleExpense>();
            if (string.IsNullOrWhiteSpace(expensesJson)) return list;
            try
            {
                var elements = JsonSerializer.Deserialize<List<JsonElement>>(expensesJson, new JsonSerializerOptions()) ?? new List<JsonElement>();
                foreach (var el in elements)
                {
                    var desc = el.TryGetProperty("description", out var d) ? d.GetString() ?? string.Empty : string.Empty;
                    DateTime date = DateTime.MinValue;
                    if (el.TryGetProperty("date", out var dt))
                    {
                        DateTime.TryParse(dt.GetString(), out date);
                    }
                    decimal amount = 0m;
                    if (el.TryGetProperty("amount", out var a) && a.TryGetDecimal(out var decAmt))
                    {
                        amount = decAmt;
                    }
                    else if (el.TryGetProperty("value", out var v) && v.TryGetDecimal(out var decVal))
                    {
                        amount = decVal;
                    }
                    var docType = el.TryGetProperty("documentType", out var dtType) ? dtType.GetString() ?? "Outros" : "Outros";
                    var hasAttachment = el.TryGetProperty("attachmentPath", out var ap)
                        && ap.ValueKind == JsonValueKind.String
                        && !string.IsNullOrWhiteSpace(ap.GetString());
                    list.Add(new SimpleExpense { Date = date, Description = desc, Amount = amount, DocumentType = docType, HasAttachment = hasAttachment });
                }
            }
            catch
            {
                // ignore parse errors and return what we have
            }
            return list;
        }

        private static readonly string[] AllowedExpenseExtensions = { ".png", ".jpg", ".jpeg", ".gif", ".webp", ".pdf" };
        private const long MaxExpenseAttachmentBytes = 10 * 1024 * 1024; // 10 MB

        private string[] GetPermissionsFromClaim()
        {
            var claim = User.FindFirst("permissions")?.Value ?? "[]";
            return JsonSerializer.Deserialize<string[]>(claim) ?? Array.Empty<string>();
        }

        private bool IsAdminUser() =>
            GetPermissionsFromClaim().Contains("root:access") || User.IsInRole("admin");

        // Aprovador: admin, permissão travels:approve ou supervisor ativo. Retorna o employee do aprovador (pode ser null p/ admin).
        private async Task<(bool Allowed, Employee? Approver)> GetApproverAsync()
        {
            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            var userId = int.TryParse(userIdClaim, out var parsed) ? parsed : 0;
            var employee = userId > 0 ? await _context.Employees.FirstOrDefaultAsync(e => e.UserId == userId) : null;
            if (IsAdminUser()) return (true, employee);
            if (GetPermissionsFromClaim().Contains("travels:approve")) return (true, employee);
            return (employee != null && employee.IsActive && employee.IsSupervisor, employee);
        }

        private async Task<bool> CanAccessTravelAsync(int travelEmployeeId)
        {
            var userPermissionsClaim = User.FindFirst("permissions")?.Value ?? "[]";
            var permissions = JsonSerializer.Deserialize<string[]>(userPermissionsClaim) ?? Array.Empty<string>();
            if (permissions.Contains("root:access") || permissions.Contains("travels:read_all"))
                return true;

            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            if (!int.TryParse(userIdClaim, out var userId) || userId <= 0)
                return false;

            var employee = await _context.Employees.FirstOrDefaultAsync(e => e.UserId == userId);
            return employee != null && employee.Id == travelEmployeeId;
        }

        [HttpGet]
        [RequirePermission("travels:read_all", "travels:read_own")]
        public async Task<IActionResult> GetTravels(
            [FromQuery] int? page = null,
            [FromQuery] int? pageSize = null,
            [FromQuery] int? vehicleId = null,
            [FromQuery] string? destination = null,
            [FromQuery] string? start = null,
            [FromQuery] string? end = null,
            [FromQuery] string? status = null,
            [FromQuery] int? employeeId = null)
        {
            try
            {
                var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
                var userId = userIdClaim != null && int.TryParse(userIdClaim.Value, out var parsedUserId) ? parsedUserId : 0;
                var userRoleClaim = User.FindFirst("role");
                var userRole = userRoleClaim?.Value ?? "";
                var userPermissionsClaim = User.FindFirst("permissions");
                var userPermissions = userPermissionsClaim?.Value ?? "[]";
                var permissions = System.Text.Json.JsonSerializer.Deserialize<string[]>(userPermissions) ?? new string[0];
                
                
                var query = _context.Travels
                    .Include(t => t.Employee)
                        .ThenInclude(e => e!.User)
                    .Include(t => t.Vehicle)
                    .AsQueryable();

                // Verificar se tem permissão para ver viagens
                if (!permissions.Contains("travels:read_all") && !permissions.Contains("travels:read_own"))
                {
                    return Ok(new List<object>());
                }
                
                // Filtrar por funcionário associado ao usuário, exceto para usuários com root:access ou travels:read_all
                var hasRootAccess = permissions.Contains("root:access");
                var hasTravelsReadAll = permissions.Contains("travels:read_all");
                
                
                int? ownEmployeeId = null;

                // Se tem root:access ou travels:read_all, não filtrar
                if (hasRootAccess || hasTravelsReadAll)
                {
                }
                else
                {
                    // Buscar o employeeId do usuário logado
                    var employee = await _context.Employees.FirstOrDefaultAsync(e => e.UserId == userId);
                    if (employee != null)
                    {
                        // Se tem funcionário associado, filtrar por esse funcionário
                        ownEmployeeId = employee.Id;
                        query = query.Where(t => t.EmployeeId == employee.Id);
                    }
                    else
                    {
                        // Se não tem funcionário associado e não tem travels:read_all, não vê nenhuma viagem
                        return Ok(new List<object>());
                    }
                }

                // Filtros opcionais
                if (employeeId.HasValue)
                {
                    query = query.Where(t => t.EmployeeId == employeeId.Value);
                }
                if (!string.IsNullOrWhiteSpace(status))
                {
                    query = query.Where(t => t.Status == status);
                }
                if (vehicleId.HasValue)
                {
                    query = query.Where(t => t.VehicleId == vehicleId.Value);
                }
                if (!string.IsNullOrWhiteSpace(destination))
                {
                    var term = destination.Trim().ToLower();
                    query = query.Where(t =>
                        t.Destination.ToLower().Contains(term)
                        || (t.Observations != null && t.Observations.ToLower().Contains(term)));
                }

                DateTime startDateParsed, endDateParsed;
                if (!string.IsNullOrWhiteSpace(start) && DateTime.TryParse(start, out startDateParsed))
                {
                    query = query.Where(t => t.StartDate.Date >= startDateParsed.Date);
                }
                if (!string.IsNullOrWhiteSpace(end) && DateTime.TryParse(end, out endDateParsed))
                {
                    query = query.Where(t => t.EndDate.HasValue ? t.EndDate.Value.Date <= endDateParsed.Date : t.StartDate.Date <= endDateParsed.Date);
                }

                // Ordenação padrão (mais recentes primeiro)
                query = query.OrderByDescending(t => t.StartDate).ThenByDescending(t => t.Id);

                var totalCount = await query.CountAsync();
                var totalExpensesSum = await query.SumAsync(t => t.TotalExpenses);
                var totalAdvanceSum = await query.SumAsync(t => t.AdvanceAmount);

                // Soma de reembolsos extras em aberto (conta-corrente do funcionário) no mesmo escopo de filtro
                var reimbursementsQuery = _context.EmployeeReimbursements
                    .Where(r => r.Status == "pending")
                    .AsQueryable();

                if (ownEmployeeId.HasValue)
                    reimbursementsQuery = reimbursementsQuery.Where(r => r.EmployeeId == ownEmployeeId.Value);
                if (employeeId.HasValue)
                    reimbursementsQuery = reimbursementsQuery.Where(r => r.EmployeeId == employeeId.Value);
                if (!string.IsNullOrWhiteSpace(start) && DateTime.TryParse(start, out var startReimbDate))
                    reimbursementsQuery = reimbursementsQuery.Where(r => r.Date.Date >= startReimbDate.Date);
                if (!string.IsNullOrWhiteSpace(end) && DateTime.TryParse(end, out var endReimbDate))
                    reimbursementsQuery = reimbursementsQuery.Where(r => r.Date.Date <= endReimbDate.Date);

                var hasTravelSpecificFilters = vehicleId.HasValue || !string.IsNullOrWhiteSpace(destination);
                if (hasTravelSpecificFilters)
                {
                    var matchingTravelIds = await query.Select(t => t.Id).ToListAsync();
                    reimbursementsQuery = reimbursementsQuery.Where(r => r.TravelId.HasValue && matchingTravelIds.Contains(r.TravelId.Value));
                }

                var totalReimbursementsSum = await reimbursementsQuery.SumAsync(r => (decimal?)r.Amount) ?? 0m;

                // Paginação opcional: aplica quando page/pageSize informados
                if (page.HasValue && pageSize.HasValue && page.Value > 0 && pageSize.Value > 0)
                {
                    var skip = (page.Value - 1) * pageSize.Value;
                    query = query.Skip(skip).Take(pageSize.Value);
                }

                var travels = await query.ToListAsync();

                var pageTravelIds = travels.Select(t => t.Id).ToList();
                var travelReimbTotals = pageTravelIds.Count > 0
                    ? await _context.EmployeeReimbursements
                        .Where(r => r.Status == "pending" && r.TravelId.HasValue && pageTravelIds.Contains(r.TravelId.Value))
                        .GroupBy(r => r.TravelId!.Value)
                        .Select(g => new { TravelId = g.Key, Total = g.Sum(x => x.Amount) })
                        .ToDictionaryAsync(x => x.TravelId, x => x.Total)
                    : new Dictionary<int, decimal>();
                

                // Expor informações detalhadas de Employee quando o usuário tem permissão adequada
                // Admin/root também devem visualizar os nomes de funcionários
                // Se tem permissão para ver todas as viagens, deve ver os nomes dos funcionários
                var includeEmployeeInfo = permissions.Contains("employees:read_all")
                    || permissions.Contains("employees:read")
                    || permissions.Contains("root:access")
                    || hasTravelsReadAll;

                var items = travels.Select(t => new
                {
                    t.Id,
                    t.Destination,
                    t.Observations,
                    t.StartDate,
                    t.EndDate,
                    employeeId = t.EmployeeId,
                    t.AdvanceAmount,
                    t.TotalExpenses,
                    t.Balance,
                    ReimbursementsTotal = travelReimbTotals.TryGetValue(t.Id, out var reimbTotal) ? reimbTotal : 0m,
                    t.Status,
                    t.VehicleId,
                    Vehicle = t.Vehicle != null ? new
                    {
                        t.Vehicle.Id,
                        t.Vehicle.Model,
                        t.Vehicle.Brand,
                        t.Vehicle.Year,
                        t.Vehicle.Color,
                        t.Vehicle.Plate
                    } : null,
                    Employee = includeEmployeeInfo && t.Employee != null ? new
                    {
                        t.Employee.Id,
                        t.Employee.Name,
                        t.Employee.Document,
                        User = t.Employee.User != null ? new
                        {
                            t.Employee.User.Id,
                            t.Employee.User.Username,
                            t.Employee.User.Email
                        } : null
                    } : null,
                    Expenses = GetExpensesArray(t.Expenses),
                    t.CreatedAt,
                    t.UpdatedAt
                }).ToList();


                // Se parâmetros de paginação foram enviados, retorna envelope padronizado
                if (page.HasValue && pageSize.HasValue && page.Value > 0 && pageSize.Value > 0)
                {
                    return Ok(new
                    {
                        items,
                        totalCount,
                        totalExpensesSum,
                        totalAdvanceSum,
                        totalReimbursementsSum,
                        page = page.Value,
                        pageSize = pageSize.Value
                    });
                }

                // Compatibilidade: sem paginação -> retorna apenas array
                return Ok(items);
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = $"Erro interno: {ex.Message}" });
            }
        }

        private JsonElement[] GetExpensesArray(string? expensesJson)
        {
            if (string.IsNullOrEmpty(expensesJson))
                return new JsonElement[0];

            try
            {
                return JsonSerializer.Deserialize<JsonElement[]>(expensesJson, new JsonSerializerOptions()) ?? new JsonElement[0];
            }
            catch
            {
                return new JsonElement[0];
            }
        }

        [HttpGet("{id}")]
        [RequirePermission("travels:read_all", "travels:read_own")]
        public async Task<IActionResult> GetTravel(int id)
        {
            try
            {
                var travel = await _context.Travels
                    .Include(t => t.Employee)
                        .ThenInclude(e => e!.User)
                    .Include(t => t.Vehicle)
                    .FirstOrDefaultAsync(t => t.Id == id);

                if (travel == null)
                {
                    return NotFound();
                }

                if (!await CanAccessTravelAsync(travel.EmployeeId))
                {
                    return Forbid();
                }

                var result = new
                {
                    travel.Id,
                    travel.Destination,
                    travel.Observations,
                    travel.StartDate,
                    travel.EndDate,
                    employeeId = travel.EmployeeId,
                    travel.AdvanceAmount,
                    travel.TotalExpenses,
                    travel.Balance,
                    travel.Status,
                    travel.VehicleId,
                    Vehicle = travel.Vehicle != null ? new
                    {
                        travel.Vehicle.Id,
                        travel.Vehicle.Model,
                        travel.Vehicle.Brand,
                        travel.Vehicle.Year,
                        travel.Vehicle.Color,
                        travel.Vehicle.Plate
                    } : null,
                    Employee = travel.Employee != null ? new
                    {
                        travel.Employee.Id,
                        travel.Employee.Name,
                        travel.Employee.Document,
                        User = travel.Employee.User != null ? new
                        {
                            travel.Employee.User.Id,
                            travel.Employee.User.Username,
                            travel.Employee.User.Email
                        } : null
                    } : null,
                    Expenses = GetExpensesArray(travel.Expenses),
                    travel.CreatedAt,
                    travel.UpdatedAt
                };

                return Ok(result);
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = $"Erro interno: {ex.Message}" });
            }
        }

        [HttpPost]
        [RequirePermission("travels:create")]
        public async Task<IActionResult> CreateTravel([FromBody] Travel travel)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            // Calcular o saldo inicial
            travel.TotalExpenses = 0;
            travel.Balance = travel.AdvanceAmount;

            // Buscar configuração do tenant para saber se a aprovação de viagens está habilitada
            var config = await _context.Configurations.FirstOrDefaultAsync();
            var approvalEnabled = config?.TravelApprovalEnabled ?? true;
            travel.Status = approvalEnabled ? "pending" : "approved";

            // Se o usuário não tem permissão de ver todos os funcionários, força o EmployeeId para o funcionário associado ao usuário logado
            var permissionsClaim = User.FindFirst("permissions")?.Value ?? "[]";
            var permissions = System.Text.Json.JsonSerializer.Deserialize<string[]>(permissionsClaim) ?? new string[0];
            // Apenas employees:read_all permite escolher qualquer funcionário
            var canReadAllEmployees = permissions.Contains("employees:read_all");
            if (!canReadAllEmployees)
            {
                var userIdClaim = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier);
                var userId = userIdClaim != null && int.TryParse(userIdClaim.Value, out var parsedUserId) ? parsedUserId : 0;
                var employee = await _context.Employees.FirstOrDefaultAsync(e => e.UserId == userId);
                if (employee == null)
                {
                    return StatusCode(403, new { message = "Usuário não possui funcionário associado para criar viagem" });
                }
                if (!employee.IsActive)
                {
                    return BadRequest(new { message = "Seu cadastro de funcionário está desativado. Não é possível criar viagens." });
                }
                travel.EmployeeId = employee.Id;
            }
            else
            {
                // Verificar se o funcionário selecionado está ativo
                var selectedEmp = await _context.Employees.FindAsync(travel.EmployeeId);
                if (selectedEmp != null && !selectedEmp.IsActive)
                {
                    return BadRequest(new { message = "O funcionário selecionado está inativo." });
                }
            }

            _context.Travels.Add(travel);
            await _context.SaveChangesAsync();

            // Se a aprovação está habilitada, notificar os gestores por e-mail
            if (approvalEnabled)
            {
                try
                {
                    var managers = await _context.Users
                        .Include(u => u.Role)
                        .Where(u => u.Role.Name == "admin" && !string.IsNullOrEmpty(u.Email))
                        .ToListAsync();

                    foreach (var manager in managers)
                    {
                        var subject = "Nova Viagem Pendente de Aprovação";
                        var htmlBody = $@"
                            <h3>Nova Solicitação de Viagem</h3>
                            <p>Uma nova viagem foi cadastrada no sistema e aguarda sua aprovação:</p>
                            <ul>
                                <li><strong>Destino:</strong> {travel.Destination}</li>
                                <li><strong>Período:</strong> {travel.StartDate:dd/MM/yyyy} a {travel.EndDate:dd/MM/yyyy}</li>
                                <li><strong>Adiantamento:</strong> {travel.AdvanceAmount / 100m:C}</li>
                                <li><strong>Observações:</strong> {travel.Observations}</li>
                            </ul>
                            <p><a href='http://localhost:3001/ControleViagens/travels?pending=true'>Clique aqui para acessar o sistema e avaliar a solicitação.</a></p>";
                        
                        await _emailService.SendAsync(manager.Email, subject, htmlBody);
                    }
                }
                catch (System.Exception ex)
                {
                    System.Console.WriteLine($"Erro ao enviar e-mail de notificação de viagem: {ex.Message}");
                }
            }

            try
            {
                var ip = GetClientIpAddress();
                _context.AuditLogs.Add(new AuditLog
                {
                    TenantId = travel.TenantId,
                    UserId = int.TryParse(User.FindFirst(ClaimTypes.NameIdentifier)?.Value, out var uid) ? uid : null,
                    Username = User.Identity?.Name,
                    Action = "travel_create",
                    TableName = "Travels",
                    RecordId = travel.Id.ToString(),
                    IpAddress = ip,
                    CreatedAt = System.DateTime.UtcNow
                });
                await _context.SaveChangesAsync();
            }
            catch { }

            return CreatedAtAction(nameof(GetTravel), new { id = travel.Id }, travel);
        }

        [HttpPut("{id}")]
        [RequirePermission("travels:update")]
        public async Task<IActionResult> UpdateTravel(int id, [FromBody] Travel travelUpdate)
        {
            if (id != travelUpdate.Id)
            {
                return BadRequest();
            }

            var travel = await _context.Travels.FindAsync(id);
            if (travel == null)
            {
                return NotFound();
            }

            if (!await CanAccessTravelAsync(travel.EmployeeId))
            {
                return Forbid();
            }

            // SEGURANÇA: Impedir alteração de funcionário em viagens existentes
            // Mesmo admin não pode alterar o funcionário de uma viagem já criada
            if (travel.EmployeeId != travelUpdate.EmployeeId)
            {
                return BadRequest(new { message = "Não é permitido alterar o funcionário de uma viagem existente. Apenas o veículo e outros dados podem ser alterados." });
            }

            travel.Destination = travelUpdate.Destination;
            travel.Observations = travelUpdate.Observations;
            travel.StartDate = travelUpdate.StartDate;
            travel.EndDate = travelUpdate.EndDate;
            travel.AdvanceAmount = travelUpdate.AdvanceAmount;
            travel.Expenses = travelUpdate.Expenses;
            // SEGURANÇA: status só muda pelos endpoints de aprovação (ou admin)
            if (IsAdminUser() && !string.IsNullOrWhiteSpace(travelUpdate.Status)
                && new[] { "pending", "approved", "rejected", "completed", "cancelled" }.Contains(travelUpdate.Status))
            {
                travel.Status = travelUpdate.Status;
            }
            // EmployeeId não é alterado por segurança
            travel.VehicleId = travelUpdate.VehicleId;
            travel.UpdatedAt = System.DateTime.UtcNow;

            // Recalcular o total de despesas e o saldo
            travel.CalculateBalanceAndTotal();

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!TravelExists(id))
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

        [HttpPost("{id}/approve")]
        [RequirePermission("travels:update", "travels:approve")]
        public async Task<IActionResult> ApproveTravel(int id)
        {
            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
            var userId = userIdClaim != null && int.TryParse(userIdClaim.Value, out var parsedUserId) ? parsedUserId : 0;
            
            // Admin, travels:approve ou supervisor ativo
            var (canApprove, approver) = await GetApproverAsync();
            if (!canApprove)
            {
                return StatusCode(403, new { message = "Você precisa ser um supervisor ativo para aprovar viagens." });
            }

            var travel = await _context.Travels.FindAsync(id);
            if (travel == null)
            {
                return NotFound();
            }

            // SEGURANÇA: ninguém (exceto admin) decide a própria viagem
            if (!IsAdminUser() && approver != null && approver.Id == travel.EmployeeId)
            {
                return StatusCode(403, new { message = "Você não pode aprovar a sua própria viagem." });
            }

            travel.Status = "approved";
            travel.UpdatedAt = System.DateTime.UtcNow;
            await _context.SaveChangesAsync();

            try
            {
                var ip = GetClientIpAddress();
                _context.AuditLogs.Add(new AuditLog
                {
                    TenantId = travel.TenantId,
                    UserId = userId,
                    Username = User.Identity?.Name,
                    Action = "travel_approve",
                    TableName = "Travels",
                    RecordId = travel.Id.ToString(),
                    IpAddress = ip,
                    CreatedAt = System.DateTime.UtcNow
                });
                await _context.SaveChangesAsync();
            }
            catch { }

            return Ok(new { message = "Viagem aprovada com sucesso.", status = "approved" });
        }

        [HttpPost("{id}/reject")]
        [RequirePermission("travels:update", "travels:approve")]
        public async Task<IActionResult> RejectTravel(int id)
        {
            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
            var userId = userIdClaim != null && int.TryParse(userIdClaim.Value, out var parsedUserId) ? parsedUserId : 0;

            // Admin, travels:approve ou supervisor ativo
            var (canApprove, approver) = await GetApproverAsync();
            if (!canApprove)
            {
                return StatusCode(403, new { message = "Você precisa ser um supervisor ativo para recusar viagens." });
            }

            var travel = await _context.Travels.FindAsync(id);
            if (travel == null)
            {
                return NotFound();
            }

            // SEGURANÇA: ninguém (exceto admin) decide a própria viagem
            if (!IsAdminUser() && approver != null && approver.Id == travel.EmployeeId)
            {
                return StatusCode(403, new { message = "Você não pode recusar a sua própria viagem." });
            }

            travel.Status = "rejected";
            travel.UpdatedAt = System.DateTime.UtcNow;
            await _context.SaveChangesAsync();

            try
            {
                var ip = GetClientIpAddress();
                _context.AuditLogs.Add(new AuditLog
                {
                    TenantId = travel.TenantId,
                    UserId = userId,
                    Username = User.Identity?.Name,
                    Action = "travel_reject",
                    TableName = "Travels",
                    RecordId = travel.Id.ToString(),
                    IpAddress = ip,
                    CreatedAt = System.DateTime.UtcNow
                });
                await _context.SaveChangesAsync();
            }
            catch { }

            return Ok(new { message = "Viagem recusada com sucesso.", status = "rejected" });
        }

        [HttpGet("pending-count")]
        [RequirePermission("travels:update", "travels:approve")]
        public async Task<IActionResult> GetPendingCount()
        {
            // Contagem global só para aprovadores
            var (canApprove, _) = await GetApproverAsync();
            if (!canApprove) return Ok(new { count = 0 });
            var count = await _context.Travels.CountAsync(t => t.Status == "pending");
            return Ok(new { count });
        }

        [HttpDelete("{id}")]
        [RequirePermission("travels:delete")]
        public async Task<IActionResult> DeleteTravel(int id)
        {
            var travel = await _context.Travels.FindAsync(id);
            if (travel == null)
            {
                return NotFound();
            }

            if (!await CanAccessTravelAsync(travel.EmployeeId))
            {
                return Forbid();
            }

            _context.Travels.Remove(travel);
            await _context.SaveChangesAsync();

            try
            {
                _context.AuditLogs.Add(new AuditLog
                {
                    TenantId = travel.TenantId,
                    UserId = int.TryParse(User.FindFirst(ClaimTypes.NameIdentifier)?.Value, out var uid2) ? uid2 : null,
                    Username = User.Identity?.Name,
                    Action = "travel_delete",
                    TableName = "Travels",
                    RecordId = travel.Id.ToString(),
                    CreatedAt = System.DateTime.UtcNow
                });
                await _context.SaveChangesAsync();
            }
            catch { }

            return NoContent();
        }

        [HttpPost("{id}/expenses")]
        [RequirePermission("travels:update")]
        public async Task<IActionResult> AddExpense(int id, [FromBody] JsonElement expense)
        {
            var travel = await _context.Travels.FindAsync(id);
            if (travel == null)
            {
                return NotFound();
            }

            if (!await CanAccessTravelAsync(travel.EmployeeId))
            {
                return Forbid();
            }

            // Adicionar a nova despesa ao array de despesas
            var expenses = string.IsNullOrEmpty(travel.Expenses) 
? []
                : JsonSerializer.Deserialize<List<JsonElement>>(travel.Expenses, JsonSerializerOptions.Default);

            expenses?.Add(expense);
            travel.Expenses = JsonSerializer.Serialize(expenses);

            // Recalcular o total de despesas e o saldo
            travel.CalculateBalanceAndTotal();
            travel.UpdatedAt = System.DateTime.UtcNow;

            await _context.SaveChangesAsync();

            return Ok(new
            {
                travel.TotalExpenses,
                travel.Balance,
                Expenses = expenses
            });
            
            // Nota: interceptor já registra update; se quiser explícito por despesa:
        }

        [HttpDelete("{id}/expenses/{index}")]
        [RequirePermission("travels:update")]
        public async Task<IActionResult> RemoveExpense(int id, int index)
        {
            var travel = await _context.Travels.FindAsync(id);
            if (travel == null)
            {
                return NotFound();
            }

            if (!await CanAccessTravelAsync(travel.EmployeeId))
            {
                return Forbid();
            }

            // Remover a despesa do array de despesas
            var expenses = string.IsNullOrEmpty(travel.Expenses) 
                ? new List<JsonElement>() 
                : JsonSerializer.Deserialize<List<JsonElement>>(travel.Expenses, new JsonSerializerOptions());

            if (index < 0 || (expenses?.Count ?? 0) <= index)
            {
                return BadRequest(new { message = "Índice de despesa inválido" });
            }

            expenses?.RemoveAt(index);
            travel.Expenses = JsonSerializer.Serialize(expenses);

            // Recalcular o total de despesas e o saldo
            travel.CalculateBalanceAndTotal();
            travel.UpdatedAt = System.DateTime.UtcNow;

            await _context.SaveChangesAsync();

            return Ok(new
            {
                travel.TotalExpenses,
                travel.Balance,
                Expenses = expenses
            });
        }

        [HttpPut("{id}/status")]
        [RequirePermission("travels:update", "travels:approve")]
        public async Task<IActionResult> UpdateStatus(int id, [FromBody] string status)
        {
            var (canApprove, approver) = await GetApproverAsync();
            if (!canApprove)
            {
                return StatusCode(403, new { message = "Apenas aprovadores podem alterar o status da viagem." });
            }

            var travel = await _context.Travels.FindAsync(id);
            if (travel == null)
            {
                return NotFound();
            }

            if (!IsAdminUser() && approver != null && approver.Id == travel.EmployeeId)
            {
                return StatusCode(403, new { message = "Você não pode alterar o status da sua própria viagem." });
            }

            // Validar o status
            if (status != "pending" && status != "approved" && status != "rejected" && status != "completed" && status != "cancelled")
            {
                return BadRequest(new { message = "Status inválido" });
            }

            travel.Status = status;
            travel.UpdatedAt = System.DateTime.UtcNow;

            await _context.SaveChangesAsync();

            return NoContent();
        }

        [HttpGet("dashboard")]
        [RequirePermission("dashboard:view")]
        public async Task<IActionResult> GetDashboardData([FromQuery] DateTime? from = null, [FromQuery] DateTime? to = null)
        {
            try
            {
                var userIdClaim = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier);
                var userId = userIdClaim != null && int.TryParse(userIdClaim.Value, out var parsedUserId) ? parsedUserId : 0;
                var userRoleClaim = User.FindFirst("role");
                var userRole = userRoleClaim?.Value ?? "";
                var userPermissionsClaim = User.FindFirst("permissions");
                var userPermissions = userPermissionsClaim?.Value ?? "[]";
                var permissions = System.Text.Json.JsonSerializer.Deserialize<string[]>(userPermissions) ?? new string[0];
                
                var query = _context.Travels
                    .Include(t => t.Employee)
                        .ThenInclude(e => e!.User)
                    .AsQueryable();

                // Filtrar por funcionário associado ao usuário, exceto para usuários com root:access ou travels:read_all
                int? scopeEmployeeId = null;
                if (!permissions.Contains("root:access") && !permissions.Contains("travels:read_all"))
                {
                    var employee = await _context.Employees.FirstOrDefaultAsync(e => e.UserId == userId);
                    if (employee != null)
                    {
                        // Se tem funcionário associado, filtrar por esse funcionário
                        scopeEmployeeId = employee.Id;
                        query = query.Where(t => t.EmployeeId == employee.Id);
                    }
                    else
                    {
                        // Se não tem funcionário associado e não tem travels:read_all, não vê nenhuma viagem
                        return Ok(new
                        {
                            totalTravels = 0,
                            totalExpenses = 0m,
                            monthlyExpenses = new List<object>(),
                            monthlyTravels = new List<object>(),
                            expensesByDocumentType = new List<object>(),
                            expensesByDestination = new List<object>(),
                            travelsStatusDistribution = new List<object>(),
                            previous = (object?)null,
                            attention = new { missingReceiptsCount = 0, missingReceiptsTravels = new List<object>(), oldReimbursementsCount = 0, oldReimbursementsTotal = 0m, pendingApprovalsCount = 0, oldestPendingDays = 0 }
                        });
                    }
                }

                var scopedTravels = await query.ToListAsync();

                // Período (inclusivo, por data de início da viagem)
                var periodFrom = from?.Date;
                var periodTo = to?.Date.AddDays(1).AddTicks(-1);
                bool InPeriod(Travel t, DateTime? f, DateTime? tEnd) =>
                    (!f.HasValue || t.StartDate >= f.Value) && (!tEnd.HasValue || t.StartDate <= tEnd.Value);

                var travels = scopedTravels.Where(t => InPeriod(t, periodFrom, periodTo)).ToList();
                var expensesByTravel = travels.ToDictionary(t => t.Id, t => ParseExpenses(t.Expenses));
                var allExpenses = expensesByTravel.Values.SelectMany(x => x).ToList();

                // Período anterior de mesmo tamanho (para variação dos KPIs)
                object? previous = null;
                if (periodFrom.HasValue && periodTo.HasValue)
                {
                    var prevTo = periodFrom.Value.AddTicks(-1);
                    var prevFrom = prevTo - (periodTo.Value - periodFrom.Value);
                    var prevTravels = scopedTravels.Where(t => InPeriod(t, prevFrom, prevTo)).ToList();
                    previous = new
                    {
                        totalTravels = prevTravels.Count,
                        totalExpenses = prevTravels.Sum(t => ParseExpenses(t.Expenses).Sum(e => e.Amount))
                    };
                }

                // Meses do período (ou do intervalo dos dados quando sem período)
                var datedExpenses = allExpenses.Where(e => e.Date != DateTime.MinValue).ToList();
                DateTime? firstMonth = periodFrom ?? (travels.Count > 0 ? travels.Min(t => t.StartDate) : (DateTime?)null);
                DateTime? lastMonth = periodTo ?? (travels.Count > 0 ? travels.Max(t => t.StartDate) : (DateTime?)null);
                if (!periodFrom.HasValue && datedExpenses.Count > 0)
                {
                    var minExp = datedExpenses.Min(e => e.Date);
                    var maxExp = datedExpenses.Max(e => e.Date);
                    if (firstMonth == null || minExp < firstMonth) firstMonth = minExp;
                    if (lastMonth == null || maxExp > lastMonth) lastMonth = maxExp;
                }
                var monthKeys = new List<string>();
                if (firstMonth.HasValue && lastMonth.HasValue)
                {
                    var cursor = new DateTime(firstMonth.Value.Year, firstMonth.Value.Month, 1);
                    var endMonth = new DateTime(lastMonth.Value.Year, lastMonth.Value.Month, 1);
                    while (cursor <= endMonth && monthKeys.Count < 60)
                    {
                        monthKeys.Add($"{cursor.Year}-{cursor.Month:D2}");
                        cursor = cursor.AddMonths(1);
                    }
                }

                var expenseByMonth = datedExpenses
                    .GroupBy(e => $"{e.Date.Year}-{e.Date.Month:D2}")
                    .ToDictionary(g => g.Key, g => g.Sum(e => e.Amount));
                var travelsByMonth = travels
                    .GroupBy(t => $"{t.StartDate.Year}-{t.StartDate.Month:D2}")
                    .ToDictionary(g => g.Key, g => g.Count());
                var monthlyTravels = monthKeys
                    .Select(k => new { month = k, count = travelsByMonth.TryGetValue(k, out var c) ? c : 0 })
                    .ToList();

                // Atenção: viagens do período com gastos sem comprovante
                var missingReceipts = travels
                    .Select(t => new { travel = t, missing = expensesByTravel[t.Id].Count(e => !e.HasAttachment && e.Amount > 0) })
                    .Where(x => x.missing > 0)
                    .OrderByDescending(x => x.missing)
                    .ToList();

                // Atenção: reembolsos extras pendentes há mais de 30 dias e aprovações paradas (situação atual)
                var limitDate = DateTime.UtcNow.Date.AddDays(-30);
                var oldReimbQuery = _context.EmployeeReimbursements.Where(r => r.Status == "pending" && r.Date < limitDate);
                if (scopeEmployeeId.HasValue) oldReimbQuery = oldReimbQuery.Where(r => r.EmployeeId == scopeEmployeeId.Value);
                var oldReimbCount = await oldReimbQuery.CountAsync();
                var oldReimbTotal = oldReimbCount > 0 ? await oldReimbQuery.SumAsync(r => r.Amount) : 0m;

                var approvalConfig = await _context.Configurations.AsNoTracking().FirstOrDefaultAsync();
                var approvalEnabled = approvalConfig?.TravelApprovalEnabled ?? true;
                var pendingTravels = approvalEnabled
                    ? scopedTravels.Where(t => t.Status == "pending").ToList()
                    : new List<Travel>();
                var oldestPendingDays = pendingTravels.Count > 0
                    ? Math.Max(0, (int)(DateTime.UtcNow - pendingTravels.Min(t => t.CreatedAt)).TotalDays)
                    : 0;

                var attention = new
                {
                    missingReceiptsCount = missingReceipts.Count,
                    missingReceiptsTravels = missingReceipts.Take(5).Select(x => new
                    {
                        id = x.travel.Id,
                        destination = x.travel.Destination,
                        employee = x.travel.Employee?.Name ?? "",
                        startDate = x.travel.StartDate,
                        missing = x.missing
                    }).ToList(),
                    oldReimbursementsCount = oldReimbCount,
                    oldReimbursementsTotal = oldReimbTotal,
                    pendingApprovalsCount = pendingTravels.Count,
                    oldestPendingDays,
                    approvalEnabled
                };
                
                // Calcular totais
                var totalTravels = travels.Count;
                var totalExpenses = allExpenses.Sum(e => e.Amount);

                // Gastos mensais (todos os meses do período, inclusive zerados)
                var monthlyExpenses = monthKeys
                    .Select(k => new { month = k, total = expenseByMonth.TryGetValue(k, out var v) ? v : 0m })
                    .ToList();

                // Calcular gastos por tipo de comprovante (documentType)
                var expensesByDocumentType = allExpenses
                    .GroupBy(e => e.DocumentType)
                    .Select(g => new
                    {
                        type = g.Key,
                        total = g.Sum(e => e.Amount)
                    })
                    .OrderByDescending(x => x.total)
                    .ToList();

                // Calcular gastos por destino (cidade)
                var expensesByDestination = travels
                    .GroupBy(t => t.Destination)
                    .Select(g => new
                    {
                        destination = g.Key,
                        total = g.Sum(t => ParseExpenses(t.Expenses).Sum(e => e.Amount))
                    })
                    .OrderByDescending(x => x.total)
                    .Take(5)
                    .ToList();

                // Calcular distribuição por status de viagem
                var travelsStatusDistribution = travels
                    .GroupBy(t => t.Status)
                    .Select(g => new
                    {
                        status = g.Key,
                        count = g.Count()
                    })
                    .ToList();

                var result = new
                {
                    totalTravels,
                    totalExpenses,
                    monthlyExpenses,
                    monthlyTravels,
                    expensesByDocumentType,
                    expensesByDestination,
                    travelsStatusDistribution,
                    previous,
                    attention
                };

                return Ok(result);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Erro ao montar dados do dashboard");
                return StatusCode(500, new { message = "Erro interno do servidor" });
            }
        }

        public class UploadExpenseAttachmentRequest
        {
            public IFormFile File { get; set; } = null!;
            public string ExpenseIndex { get; set; } = string.Empty;
        }

        [HttpPost("{id}/expenses/upload")]
        [RequirePermission("travels:update")]
        public async Task<IActionResult> UploadExpenseAttachment(int id, [FromForm] UploadExpenseAttachmentRequest request)
        {
            var file = request?.File;
            var rawExpenseIndex = request?.ExpenseIndex ?? "0";
            var safeExpenseIndex = new string(rawExpenseIndex.Where(char.IsDigit).ToArray());
            if (string.IsNullOrEmpty(safeExpenseIndex)) safeExpenseIndex = "0";

            if (file == null || file.Length == 0 || file.Length > MaxExpenseAttachmentBytes)
            {
                return BadRequest(new { message = "Arquivo inválido ou acima do limite permitido (10 MB)." });
            }

            var ext = System.IO.Path.GetExtension(file.FileName).ToLowerInvariant();
            if (!AllowedExpenseExtensions.Contains(ext))
            {
                return BadRequest(new { message = "Tipo de arquivo não permitido. Envie apenas imagem ou PDF." });
            }

            var travel = await _context.Travels.FindAsync(id);
            if (travel == null)
            {
                return NotFound();
            }

            if (!await CanAccessTravelAsync(travel.EmployeeId))
            {
                return Forbid();
            }

            var uploadsFolder = System.IO.Path.Combine(Directory.GetCurrentDirectory(), "wwwroot", "uploads", "expenses");
            if (!Directory.Exists(uploadsFolder))
                Directory.CreateDirectory(uploadsFolder);

            var fileName = $"{id}_{safeExpenseIndex}_{Guid.NewGuid()}{ext}";
            var filePath = System.IO.Path.Combine(uploadsFolder, fileName);

            using (var stream = new System.IO.FileStream(filePath, System.IO.FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            var relativePath = $"/uploads/expenses/{fileName}";

            return Ok(new { 
                filePath = relativePath,
                fileName = System.IO.Path.GetFileName(file.FileName),
                size = file.Length
            });
        }

        [HttpGet("expenses/download/{fileName}")]
        [RequirePermission("travels:read_all", "travels:read_own")]
        public async Task<IActionResult> DownloadExpenseAttachment(string fileName)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(fileName)
                    || fileName.Contains("..")
                    || System.IO.Path.GetFileName(fileName) != fileName)
                {
                    return BadRequest(new { message = "Nome de arquivo inválido" });
                }

                // Extrair o ID da viagem do nome do arquivo (formato: {travelId}_{expenseIndex}_{guid}.{ext})
                var fileNameParts = fileName.Split('_');
                if (fileNameParts.Length < 3 || !int.TryParse(fileNameParts[0], out var travelId))
                {
                    return BadRequest(new { message = "Nome de arquivo inválido" });
                }

                var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
                var userId = userIdClaim != null && int.TryParse(userIdClaim.Value, out var parsedUserId) ? parsedUserId : 0;
                var userPermissionsClaim = User.FindFirst("permissions");
                var userPermissions = userPermissionsClaim?.Value ?? "[]";
                var permissions = System.Text.Json.JsonSerializer.Deserialize<string[]>(userPermissions) ?? Array.Empty<string>();

                if (!permissions.Contains("root:access") && !permissions.Contains("travels:read_all"))
                {
                    var travel = await _context.Travels
                        .Include(t => t.Employee)
                        .FirstOrDefaultAsync(t => t.Id == travelId);

                    if (travel == null)
                    {
                        return NotFound(new { message = "Viagem não encontrada" });
                    }

                    var employee = await _context.Employees.FirstOrDefaultAsync(e => e.UserId == userId);
                    if (employee == null || travel.EmployeeId != employee.Id)
                    {
                        return StatusCode(403, new { message = "Você não tem permissão para acessar este arquivo" });
                    }
                }

                var uploadsRoot = System.IO.Path.GetFullPath(System.IO.Path.Combine(Directory.GetCurrentDirectory(), "wwwroot", "uploads", "expenses"));
                if (!uploadsRoot.EndsWith(System.IO.Path.DirectorySeparatorChar))
                    uploadsRoot += System.IO.Path.DirectorySeparatorChar;
                var filePath = System.IO.Path.GetFullPath(System.IO.Path.Combine(uploadsRoot, fileName));
                if (!filePath.StartsWith(uploadsRoot, StringComparison.OrdinalIgnoreCase))
                {
                    return BadRequest(new { message = "Caminho de arquivo inválido" });
                }
                
                if (!System.IO.File.Exists(filePath))
                {
                    return NotFound(new { message = "Arquivo não encontrado" });
                }

                var fileBytes = System.IO.File.ReadAllBytes(filePath);
                var contentType = GetContentType(fileName);
                
                return File(fileBytes, contentType, fileName);
            }
            catch
            {
                return StatusCode(500, new { message = "Erro interno do servidor" });
            }
        }

        private string GetContentType(string fileName)
        {
            var extension = System.IO.Path.GetExtension(fileName).ToLowerInvariant();
            return extension switch
            {
                ".pdf" => "application/pdf",
                ".jpg" or ".jpeg" => "image/jpeg",
                ".png" => "image/png",
                ".gif" => "image/gif",
                ".doc" => "application/msword",
                ".docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                ".xls" => "application/vnd.ms-excel",
                ".xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                _ => "application/octet-stream"
            };
        }

        private bool TravelExists(int id)
        {
            return _context.Travels.Any(e => e.Id == id);
        }

        private string? GetClientIpAddress()
        {
            var ip = HttpContext.Connection.RemoteIpAddress?.ToString();
            if (string.IsNullOrEmpty(ip) || ip == "::1" || ip == "127.0.0.1")
            {
                // Tentar capturar IP real através de headers de proxy
                ip = HttpContext.Request.Headers["X-Forwarded-For"].FirstOrDefault()?.Split(',').FirstOrDefault()?.Trim();
                if (string.IsNullOrEmpty(ip))
                    ip = HttpContext.Request.Headers["X-Real-IP"].FirstOrDefault();
                if (string.IsNullOrEmpty(ip))
                    ip = HttpContext.Request.Headers["CF-Connecting-IP"].FirstOrDefault();
            }
            return ip;
        }
    }
}
