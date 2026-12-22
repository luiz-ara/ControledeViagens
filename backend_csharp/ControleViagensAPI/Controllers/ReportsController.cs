using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using ControleViagensAPI.Data;
using ControleViagensAPI.Models;
using ControleViagensAPI.Middleware;
using System.Text.Json;
using ControleViagensAPI.Attributes;
using ControleViagensAPI.Services;
using QuestPDF.Fluent;
using QuestPDF.Infrastructure;
using QuestPDF.Helpers;

namespace ControleViagensAPI.Controllers
{
    [ApiController]
    [Route("api/reports")]
    [Authorize]
    public class ReportsController : ControllerBase
    {
        private const string ReportCopyrightFooter =
            "Copyright 2025 Todos os Direitos Reservados | Desenvolvido por: Luiz Eduardo Ramalho Araujo | Versão 1.0.0.18";

        private readonly ApplicationDbContext _context;
        private readonly IWebHostEnvironment _env;
        private readonly ILogger<ReportsController> _logger;

        public ReportsController(ApplicationDbContext context, IWebHostEnvironment env, ILogger<ReportsController> logger)
        {
            _context = context;
            _env = env;
            _logger = logger;
        }

        private string GetDownloadUrl(string attachmentPath)
        {
            var fileName = attachmentPath.Split('/').LastOrDefault();
            if (string.IsNullOrEmpty(fileName))
                return string.Empty;
                
            var baseUrl = $"{Request.Scheme}://{Request.Host}";
            return $"{baseUrl}/api/travels/expenses/download/{fileName}";
        }

        private class SimpleExpense
        {
            public DateTime Date { get; set; }
            public string Description { get; set; } = string.Empty;
            public decimal Amount { get; set; }
            public string? DocumentType { get; set; }
            public string? AttachmentName { get; set; }
            public string? AttachmentPath { get; set; }
        }

        private static List<SimpleExpense> SortExpensesByDate(List<SimpleExpense> expenses, string? expenseSort = "asc")
        {
            var isDesc = string.Equals(expenseSort, "desc", StringComparison.OrdinalIgnoreCase);
            return isDesc
                ? expenses.OrderByDescending(e => e.Date).ToList()
                : expenses.OrderBy(e => e.Date).ToList();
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
                    var documentType = el.TryGetProperty("documentType", out var dtProp) ? dtProp.GetString() ?? string.Empty : string.Empty;
                    var attachmentName = el.TryGetProperty("attachmentName", out var anProp) ? anProp.GetString() ?? string.Empty : string.Empty;
                    var attachmentPath = el.TryGetProperty("attachmentPath", out var apProp) ? apProp.GetString() ?? string.Empty : string.Empty;
                    
                    list.Add(new SimpleExpense { 
                        Date = date, 
                        Description = desc, 
                        Amount = amount,
                        DocumentType = documentType,
                        AttachmentName = attachmentName,
                        AttachmentPath = attachmentPath
                    });
                }
            }
            catch
            {
                // ignore parse errors and return what we have
            }
            return list;
        }

        [HttpGet("travels")]
        [RequirePermission("reports:read")]
        public async Task<IActionResult> GetTravelsReport([FromQuery] DateTime? startDate, [FromQuery] DateTime? endDate, [FromQuery] string? status = null)
        {
            var query = _context.Travels
                .Include(t => t.Employee)
                .ThenInclude(e => e!.User)
                .AsQueryable();

            // Aplicar filtros
            if (startDate.HasValue)
            {
                query = query.Where(t => t.StartDate >= startDate.Value);
            }

            if (endDate.HasValue)
            {
                query = query.Where(t => t.EndDate <= endDate.Value);
            }

            if (!string.IsNullOrEmpty(status))
            {
                query = query.Where(t => t.Status == status);
            }

            var travels = await query.ToListAsync();

            // Calcular estatísticas
            var totalTravels = travels.Count;
            var totalAdvance = travels.Sum(t => t.AdvanceAmount);
            var totalExpenses = travels.Sum(t => {
                var expenses = ParseExpenses(t.Expenses);
                return expenses.Sum(e => e.Amount);
            });

            var statusCounts = travels
                .GroupBy(t => t.Status)
                .Select(g => new { Status = g.Key, Count = g.Count() })
                .ToDictionary(x => x.Status, x => x.Count);

            var report = new
            {
                TotalTravels = totalTravels,
                TotalAdvance = totalAdvance,
                TotalExpenses = totalExpenses,
                Balance = totalAdvance - totalExpenses,
                StatusCounts = statusCounts,
                Travels = travels.Select(t => new
                {
                    t.Id,
                    t.Destination,
                    t.StartDate,
                    t.EndDate,
                    t.Status,
                    t.AdvanceAmount,
                    Expenses = SortExpensesByDate(ParseExpenses(t.Expenses)),
                    Balance = t.AdvanceAmount - ParseExpenses(t.Expenses).Sum(e => e.Amount),
                    Employee = new
                    {
                        t.Employee!.Id,
                        t.Employee.Name,
                        t.Employee.Document,
                        User = new
                        {
                            t.Employee.User!.Id,
                            t.Employee.User.Username,
                            t.Employee.User.Email
                        }
                    },
                    t.CreatedAt,
                    t.UpdatedAt
                })
            };

            return Ok(report);
        }

        [HttpGet("employees")]
        [RequirePermission("reports:read")]
        public async Task<IActionResult> GetEmployeesReport([FromQuery] DateTime? startDate, [FromQuery] DateTime? endDate)
        {
            var employees = await _context.Employees
                .Include(e => e.User)
                .ToListAsync();

            var travelsQuery = _context.Travels.AsQueryable();

            // Aplicar filtros de data
            if (startDate.HasValue)
            {
                travelsQuery = travelsQuery.Where(t => t.StartDate >= startDate.Value);
            }

            if (endDate.HasValue)
            {
                travelsQuery = travelsQuery.Where(t => t.EndDate <= endDate.Value);
            }

            var travels = await travelsQuery.ToListAsync();

            var employeeReports = employees.Select(e => {
                var employeeTravels = travels.Where(t => t.EmployeeId == e.Id).ToList();
                var totalTravels = employeeTravels.Count;
                var totalAdvance = employeeTravels.Sum(t => t.AdvanceAmount);
                var totalExpenses = employeeTravels.Sum(t => ParseExpenses(t.Expenses).Sum(ex => ex.Amount));

                return new
                {
                    Employee = new
                    {
                        e.Id,
                        e.Name,
                        e.Document,
                        User = new
                        {
                            e.User.Id,
                            e.User.Username,
                            e.User.Email
                        }
                    },
                    TotalTravels = totalTravels,
                    TotalAdvance = totalAdvance,
                    TotalExpenses = totalExpenses,
                    Balance = totalAdvance - totalExpenses
                };
            });

            var report = new
            {
                TotalEmployees = employees.Count,
                EmployeeReports = employeeReports
            };

            return Ok(report);
        }

        private async Task<bool> CanAccessTravelForReportAsync(int travelEmployeeId)
        {
            var userPermissionsClaim = User.FindFirst("permissions")?.Value ?? "[]";
            var permissions = JsonSerializer.Deserialize<string[]>(userPermissionsClaim) ?? Array.Empty<string>();
            if (permissions.Contains("root:access") || permissions.Contains("travels:read_all"))
                return true;

            var userIdClaim = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            if (!int.TryParse(userIdClaim, out var userId) || userId <= 0)
                return false;

            var emp = await _context.Employees.FirstOrDefaultAsync(e => e.UserId == userId);
            return emp != null && emp.Id == travelEmployeeId;
        }

        [HttpGet("pdf/{id}")]
        [RequirePermission("reports:read")]
        public async Task<IActionResult> GetTravelPdf(int id, [FromQuery] bool includeAttachments = false, [FromQuery] string? expenseSort = "asc")
        {
            try
            {
                var travel = await _context.Travels
                .Include(t => t.Employee)
                .ThenInclude(e => e!.User)
                .Include(t => t.Vehicle)
                .FirstOrDefaultAsync(t => t.Id == id);
            if (travel == null) return NotFound();
            if (!await CanAccessTravelForReportAsync(travel.EmployeeId)) return Forbid();
            var expenses = SortExpensesByDate(ParseExpenses(travel.Expenses), expenseSort);
            var totalExpenses = expenses.Sum(e => e.Amount);
            var isDescSort = string.Equals(expenseSort, "desc", StringComparison.OrdinalIgnoreCase);
            var travelReimbursementsQuery = _context.EmployeeReimbursements
                .Where(r => r.TravelId == travel.Id && r.Status == "pending");
            var travelReimbursements = isDescSort
                ? await travelReimbursementsQuery.OrderByDescending(r => r.Date).ThenByDescending(r => r.Id).ToListAsync()
                : await travelReimbursementsQuery.OrderBy(r => r.Date).ThenBy(r => r.Id).ToListAsync();
            var balance = travel.AdvanceAmount - totalExpenses;

            QuestPDF.Settings.License = LicenseType.Community;
            var companyCfg = _context.Configurations.FirstOrDefault();
            var logoBytes = TryLoadReportLogoBytes(companyCfg);

            var document = Document.Create(container =>
            {
                container.Page(page =>
                {
                    ComposeAccountabilityPdfPage(page, travel, companyCfg, logoBytes, expenses, totalExpenses, balance, travelReimbursements);
                });

                // Páginas com anexos (se solicitado)
                if (includeAttachments)
                {
                    var expensesWithAttachments = expenses.Where(e => !string.IsNullOrEmpty(e.AttachmentName) && !string.IsNullOrEmpty(e.AttachmentPath)).ToList();
                    if (expensesWithAttachments.Any())
                    {
                        foreach (var expense in expensesWithAttachments)
                        {
                            container.Page(page =>
                            {
                                page.Size(PageSizes.A4);
                                page.Margin(2, Unit.Centimetre);
                                page.PageColor(Colors.White);
                                page.DefaultTextStyle(x => x.FontSize(12));

                                page.Header().Column(col =>
                                {
                                    col.Item().Text($"Anexo: {expense.AttachmentName}").FontSize(16).SemiBold();
                                    col.Item().PaddingTop(5).Text($"Viagem: {travel.Destination} - {travel.Employee?.Name}").FontSize(10);
                                });

                                page.Content().Column(col =>
                                {
                                    col.Spacing(10);

                                    // Informações do gasto
                                    col.Item().Border(1).Padding(10).Column(expenseBox =>
                                    {
                                        expenseBox.Spacing(5);
                                        expenseBox.Item().Text(txt =>
                                        {
                                            txt.Span("Data: ").SemiBold();
                                            txt.Span(expense.Date == DateTime.MinValue ? "" : expense.Date.ToString("dd/MM/yyyy"));
                                        });
                                        expenseBox.Item().Text(txt =>
                                        {
                                            txt.Span("Descrição: ").SemiBold();
                                            txt.Span(expense.Description ?? "");
                                        });
                                        expenseBox.Item().Text(txt =>
                                        {
                                            txt.Span("Valor: ").SemiBold();
                                            txt.Span($"R$ {expense.Amount:F2}");
                                        });
                                        if (!string.IsNullOrEmpty(expense.DocumentType))
                                        {
                                            expenseBox.Item().Text(txt =>
                                            {
                                                txt.Span("Tipo de Documento: ").SemiBold();
                                                txt.Span(expense.DocumentType);
                                            });
                                        }
                                    });

                                    // Incluir o arquivo real
                                    try
                                    {
                                        var filePath = System.IO.Path.Combine(Directory.GetCurrentDirectory(), "wwwroot", expense.AttachmentPath!.TrimStart('/'));
                                        if (System.IO.File.Exists(filePath))
                                        {
                                            var fileBytes = System.IO.File.ReadAllBytes(filePath);
                                            var fileExtension = System.IO.Path.GetExtension(expense.AttachmentName!).ToLowerInvariant();
                                            
                                            if (fileExtension == ".pdf")
                                            {
                                                // Para PDFs, adicionar link para download
                                                var downloadUrl = GetDownloadUrl(expense.AttachmentPath);
                                                col.Item().PaddingTop(10).Text(txt =>
                                                {
                                                    txt.Span("Arquivo PDF anexo: ").FontSize(10);
                                                    txt.Span(expense.AttachmentName).FontSize(10).FontColor(Colors.Blue.Medium).Underline();
                                                });
                                                col.Item().Text($"Link: {downloadUrl}").FontSize(8).FontColor(Colors.Grey.Medium);
                                                col.Item().Text("Copie o link acima para baixar o arquivo original").FontSize(8).FontColor(Colors.Grey.Medium);
                                            }
                                            else if (new[] { ".jpg", ".jpeg", ".png", ".gif" }.Contains(fileExtension))
                                            {
                                                // Para imagens, tentar incluir no PDF
                                                try
                                                {
                                                    col.Item().PaddingTop(10).Image(fileBytes).FitArea();
                                                }
                                                catch
                                                {
                                                    col.Item().PaddingTop(10).Text("Imagem anexa - consulte o arquivo original para visualização completa").FontSize(10).FontColor(Colors.Blue.Medium);
                                                }
                                            }
                                            else
                                            {
                                                // Para outros tipos, mostrar link para download
                                                var downloadUrl = GetDownloadUrl(expense.AttachmentPath);
                                                col.Item().PaddingTop(10).Text(txt =>
                                                {
                                                    txt.Span("Arquivo anexo: ").FontSize(10);
                                                    txt.Span(expense.AttachmentName).FontSize(10).FontColor(Colors.Blue.Medium).Underline();
                                                });
                                                col.Item().Text($"Tipo: {fileExtension.ToUpper()}").FontSize(8).FontColor(Colors.Grey.Medium);
                                                col.Item().Text($"Link: {downloadUrl}").FontSize(8).FontColor(Colors.Grey.Medium);
                                                col.Item().Text("Copie o link acima para baixar o arquivo original").FontSize(8).FontColor(Colors.Grey.Medium);
                                            }
                                        }
                                        else
                                        {
                                            col.Item().PaddingTop(10).Text("Arquivo não encontrado no servidor").FontSize(10).FontColor(Colors.Red.Medium);
                                        }
                                    }
                                    catch (Exception ex)
                                    {
                                        col.Item().PaddingTop(10).Text($"Erro ao carregar arquivo: {ex.Message}").FontSize(10).FontColor(Colors.Red.Medium);
                                    }
                                });

                                page.Footer().Column(col =>
                                {
                                    col.Item().AlignCenter().Text(ReportCopyrightFooter).FontSize(7);
                                    col.Item().PaddingTop(4).AlignRight().Text($"Anexo {expensesWithAttachments.IndexOf(expense) + 1} de {expensesWithAttachments.Count}").FontSize(8);
                                    col.Item().Text($"Gerado em: {DateTime.Now:dd/MM/yyyy HH:mm}").FontSize(8);
                                });
                            });
                        }
                    }
                }
            });

            using var stream = new System.IO.MemoryStream();
            document.GeneratePdf(stream);
            var bytes = stream.ToArray();
            return File(bytes, "application/pdf", $"relatorio_viagem_{id}.pdf");
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Erro ao gerar PDF da viagem {TravelId}", id);
                Console.WriteLine($"[PDF ERRO] Viagem {id}: {ex}");
                return StatusCode(500, new { message = "Erro ao gerar PDF." });
            }
        }

        [HttpGet("excel/{id}")]
        [RequirePermission("reports:read")]
        public async Task<IActionResult> GetTravelExcel(int id, [FromQuery] string? expenseSort = "asc")
        {
            var travel = await _context.Travels
                .Include(t => t.Employee)
                .ThenInclude(e => e!.User)
                .FirstOrDefaultAsync(t => t.Id == id);
            if (travel == null) return NotFound();
            if (!await CanAccessTravelForReportAsync(travel.EmployeeId)) return Forbid();

            var expenses = SortExpensesByDate(ParseExpenses(travel.Expenses), expenseSort);
            var headers = new[] { "Campo", "Valor" };
            var metaRows = new List<IReadOnlyList<object?>>
            {
                new object?[] { "Destino", travel.Destination },
                new object?[] { "Período início", travel.StartDate.ToString("dd/MM/yyyy") },
                new object?[] { "Período fim", travel.EndDate.HasValue ? travel.EndDate.Value.ToString("dd/MM/yyyy") : "" },
                new object?[] { "Funcionário", travel.Employee?.Name ?? "" },
                new object?[] { "Adiantamento", travel.AdvanceAmount },
            };
            if (!string.IsNullOrWhiteSpace(travel.Observations))
                metaRows.Add(new object?[] { "Observações", travel.Observations });

            var expenseHeaders = new[] { "Data", "Descrição", "Valor" };
            var expenseRows = expenses.Select(e => (IReadOnlyList<object?>)new object?[]
            {
                e.Date.ToString("dd/MM/yyyy"),
                e.Description ?? "",
                e.Amount
            }).ToList();

            using var workbook = new ClosedXML.Excel.XLWorkbook();
            var info = workbook.Worksheets.Add("Viagem");
            info.Cell(1, 1).Value = "Campo";
            info.Cell(1, 2).Value = "Valor";
            info.Range(1, 1, 1, 2).Style.Font.Bold = true;
            var r = 2;
            foreach (var row in metaRows)
            {
                info.Cell(r, 1).Value = row[0]?.ToString() ?? "";
                info.Cell(r, 2).Value = row[1]?.ToString() ?? "";
                r++;
            }
            var expSheet = workbook.Worksheets.Add("Despesas");
            for (var c = 0; c < expenseHeaders.Length; c++)
                expSheet.Cell(1, c + 1).Value = expenseHeaders[c];
            expSheet.Range(1, 1, 1, expenseHeaders.Length).Style.Font.Bold = true;
            var er = 2;
            foreach (var row in expenseRows)
            {
                expSheet.Cell(er, 1).Value = row[0]?.ToString() ?? "";
                expSheet.Cell(er, 2).Value = row[1]?.ToString() ?? "";
                expSheet.Cell(er, 3).Value = Convert.ToDouble(row[2] ?? 0);
                er++;
            }
            info.Columns().AdjustToContents();
            expSheet.Columns().AdjustToContents();
            using var stream = new MemoryStream();
            workbook.SaveAs(stream);
            return File(stream.ToArray(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", $"relatorio_viagem_{id}.xlsx");
        }

        private static List<int> ParseTravelIds(string? travelIds)
        {
            if (string.IsNullOrWhiteSpace(travelIds)) return new List<int>();
            return travelIds
                .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Select(s => int.TryParse(s, out var id) && id > 0 ? id : 0)
                .Where(id => id > 0)
                .Distinct()
                .ToList();
        }

        private async Task<IQueryable<Travel>> BuildTravelsQueryAsync(
            DateTime? startDate,
            DateTime? endDate,
            int? vehicleId,
            string? destination,
            int? employeeId = null,
            string? status = null,
            string? travelIds = null)
        {
            var userIdClaim = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier);
            var userId = userIdClaim != null && int.TryParse(userIdClaim.Value, out var parsedUserId) ? parsedUserId : 0;
            var userPermissionsClaim = User.FindFirst("permissions");
            var userPermissions = userPermissionsClaim?.Value ?? "[]";
            var permissions = JsonSerializer.Deserialize<string[]>(userPermissions) ?? Array.Empty<string>();

            var hasRootAccess = permissions.Contains("root:access");
            var hasTravelsReadAll = permissions.Contains("travels:read_all");

            var query = _context.Travels
                .Include(t => t.Employee)
                .Include(t => t.Vehicle)
                .AsQueryable();

            if (!hasRootAccess && !hasTravelsReadAll)
            {
                var emp = await _context.Employees.FirstOrDefaultAsync(e => e.UserId == userId);
                if (emp != null)
                {
                    query = query.Where(t => t.EmployeeId == emp.Id);
                }
                else
                {
                    query = query.Where(t => false);
                }
            }

            var selectedIds = ParseTravelIds(travelIds);
            if (selectedIds.Count > 0)
            {
                query = query.Where(t => selectedIds.Contains(t.Id));
                return query;
            }

            if (employeeId.HasValue)
                query = query.Where(t => t.EmployeeId == employeeId.Value);
            if (!string.IsNullOrWhiteSpace(status))
                query = query.Where(t => t.Status == status);
            if (vehicleId.HasValue)
                query = query.Where(t => t.VehicleId == vehicleId.Value);
            if (!string.IsNullOrWhiteSpace(destination))
            {
                var term = destination.Trim().ToLower();
                query = query.Where(t =>
                    (t.Destination != null && t.Destination.ToLower().Contains(term))
                    || (t.Observations != null && t.Observations.ToLower().Contains(term)));
            }
            if (startDate.HasValue)
            {
                var sDate = startDate.Value.Date;
                query = query.Where(t => t.StartDate.Date >= sDate);
            }
            if (endDate.HasValue)
            {
                var eDate = endDate.Value.Date;
                query = query.Where(t => t.EndDate.HasValue ? t.EndDate.Value.Date <= eDate : t.StartDate.Date <= eDate);
            }

            return query;
        }

        private async Task<List<EmployeeReimbursement>> GetFilteredPendingReimbursementsAsync(
            DateTime? startDate,
            DateTime? endDate,
            int? vehicleId,
            string? destination,
            int? employeeId,
            List<int> matchingTravelIds,
            bool restrictToMatchingTravels = false)
        {
            var userIdClaim = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier);
            var userId = userIdClaim != null && int.TryParse(userIdClaim.Value, out var parsedUserId) ? parsedUserId : 0;
            var userPermissionsClaim = User.FindFirst("permissions");
            var userPermissions = userPermissionsClaim?.Value ?? "[]";
            var permissions = JsonSerializer.Deserialize<string[]>(userPermissions) ?? Array.Empty<string>();

            var hasRootAccess = permissions.Contains("root:access");
            var hasTravelsReadAll = permissions.Contains("travels:read_all");

            var query = _context.EmployeeReimbursements
                .Include(r => r.Employee)
                .Include(r => r.Travel)
                .Where(r => r.Status == "pending")
                .AsQueryable();

            if (!hasRootAccess && !hasTravelsReadAll)
            {
                var emp = await _context.Employees.FirstOrDefaultAsync(e => e.UserId == userId);
                if (emp != null)
                {
                    query = query.Where(r => r.EmployeeId == emp.Id);
                }
                else
                {
                    return new List<EmployeeReimbursement>();
                }
            }

            if (restrictToMatchingTravels)
            {
                query = query.Where(r => r.TravelId.HasValue && matchingTravelIds.Contains(r.TravelId.Value));
                return await query
                    .OrderBy(r => r.Date)
                    .ThenBy(r => r.Id)
                    .ToListAsync();
            }

            if (employeeId.HasValue)
                query = query.Where(r => r.EmployeeId == employeeId.Value);
            if (startDate.HasValue)
                query = query.Where(r => r.Date.Date >= startDate.Value.Date);
            if (endDate.HasValue)
                query = query.Where(r => r.Date.Date <= endDate.Value.Date);

            var hasTravelSpecificFilters = vehicleId.HasValue || !string.IsNullOrWhiteSpace(destination);
            if (hasTravelSpecificFilters)
            {
                query = query.Where(r => r.TravelId.HasValue && matchingTravelIds.Contains(r.TravelId.Value));
            }

            return await query
                .OrderBy(r => r.Date)
                .ThenBy(r => r.Id)
                .ToListAsync();
        }

        private async Task<(string PeriodLabel, string EmployeeLabel, string VehicleLabel, string DestinationLabel, string StatusLabel)> BuildFilterSummaryLabelsAsync(
            DateTime? startDate,
            DateTime? endDate,
            int? vehicleId,
            string? destination,
            int? employeeId,
            string? status)
        {
            string periodLabel;
            if (startDate.HasValue && endDate.HasValue)
                periodLabel = $"{startDate.Value:dd/MM/yyyy} até {endDate.Value:dd/MM/yyyy}";
            else if (startDate.HasValue)
                periodLabel = $"A partir de {startDate.Value:dd/MM/yyyy}";
            else if (endDate.HasValue)
                periodLabel = $"Até {endDate.Value:dd/MM/yyyy}";
            else
                periodLabel = "Todo o período";

            string employeeLabel = "Todos";
            if (employeeId.HasValue)
            {
                var emp = await _context.Employees.AsNoTracking().FirstOrDefaultAsync(e => e.Id == employeeId.Value);
                employeeLabel = emp?.Name ?? $"ID {employeeId.Value}";
            }

            string vehicleLabel = "Todos";
            if (vehicleId.HasValue)
            {
                var veh = await _context.Vehicles.AsNoTracking().FirstOrDefaultAsync(v => v.Id == vehicleId.Value);
                vehicleLabel = veh != null ? $"{veh.Brand} {veh.Model} ({veh.Plate})" : $"ID {vehicleId.Value}";
            }

            string destinationLabel = string.IsNullOrWhiteSpace(destination) ? "Todos" : destination.Trim();

            string statusLabel = status?.ToLowerInvariant() switch
            {
                "approved" => "Aprovada",
                "pending" => "Pendente",
                "rejected" => "Recusada",
                null or "" => "Todos",
                _ => status!
            };

            return (periodLabel, employeeLabel, vehicleLabel, destinationLabel, statusLabel);
        }

        [HttpGet("excel/travels")]
        [RequirePermission("reports:read")]
        public async Task<IActionResult> GetTravelsTotalExcel(
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate,
            [FromQuery] int? vehicleId,
            [FromQuery] string? destination,
            [FromQuery] int? employeeId = null,
            [FromQuery] string? status = null,
            [FromQuery] string? travelIds = null)
        {
            var hasSelectedIds = ParseTravelIds(travelIds).Count > 0;
            var baseQuery = await BuildTravelsQueryAsync(startDate, endDate, vehicleId, destination, employeeId, status, travelIds);
            var travels = await baseQuery
                .OrderByDescending(t => t.StartDate)
                .ThenByDescending(t => t.Id)
                .ToListAsync();

            var filterLabels = await BuildFilterSummaryLabelsAsync(startDate, endDate, vehicleId, destination, employeeId, status);

            using var workbook = new ClosedXML.Excel.XLWorkbook();
            var sheet = workbook.Worksheets.Add("Relatório Total");

            // Bloco de Cabeçalho com Período e Filtros Pesquisados
            sheet.Cell(1, 1).Value = "RELATÓRIO DE VIAGENS E GASTOS — PARÂMETROS DA PESQUISA";
            var titleRange = sheet.Range(1, 1, 1, 9);
            titleRange.Merge();
            titleRange.Style.Font.Bold = true;
            titleRange.Style.Font.FontSize = 11;
            titleRange.Style.Font.FontColor = ClosedXML.Excel.XLColor.White;
            titleRange.Style.Fill.BackgroundColor = ClosedXML.Excel.XLColor.FromHtml("#047857");

            sheet.Cell(2, 1).Value = "Período:";
            sheet.Cell(2, 1).Style.Font.Bold = true;
            sheet.Cell(2, 2).Value = filterLabels.PeriodLabel;
            sheet.Cell(2, 4).Value = "Funcionário:";
            sheet.Cell(2, 4).Style.Font.Bold = true;
            sheet.Cell(2, 5).Value = filterLabels.EmployeeLabel;
            sheet.Cell(2, 7).Value = "Status:";
            sheet.Cell(2, 7).Style.Font.Bold = true;
            sheet.Cell(2, 8).Value = filterLabels.StatusLabel;

            sheet.Cell(3, 1).Value = "Destino pesquisado:";
            sheet.Cell(3, 1).Style.Font.Bold = true;
            sheet.Cell(3, 2).Value = filterLabels.DestinationLabel;
            sheet.Cell(3, 4).Value = "Veículo:";
            sheet.Cell(3, 4).Style.Font.Bold = true;
            sheet.Cell(3, 5).Value = filterLabels.VehicleLabel;
            sheet.Cell(3, 7).Value = "Gerado em:";
            sheet.Cell(3, 7).Style.Font.Bold = true;
            sheet.Cell(3, 8).Value = DateTime.Now.ToString("dd/MM/yyyy HH:mm");

            var filterBoxRange = sheet.Range(2, 1, 3, 9);
            filterBoxRange.Style.Fill.BackgroundColor = ClosedXML.Excel.XLColor.FromHtml("#F1F5F9");
            filterBoxRange.Style.Border.OutsideBorder = ClosedXML.Excel.XLBorderStyleValues.Thin;

            var headers = new[]
            {
                "ID", "Destino / Data Gasto", "Início / Tipo Doc.", "Fim / Descrição do Gasto", "Funcionário", "Veículo", "Adiantamento (R$)", "Gastos (R$)", "Saldo (R$)"
            };

            var headerRowIdx = 5;
            for (var c = 0; c < headers.Length; c++)
            {
                var cell = sheet.Cell(headerRowIdx, c + 1);
                cell.Value = headers[c];
                cell.Style.Font.Bold = true;
                cell.Style.Font.FontColor = ClosedXML.Excel.XLColor.White;
                cell.Style.Fill.BackgroundColor = ClosedXML.Excel.XLColor.FromHtml("#059669");
            }

            var rowIdx = headerRowIdx + 1;
            decimal grandTotalAdvance = 0m;
            decimal grandTotalExpenses = 0m;

            foreach (var t in travels)
            {
                var expenses = SortExpensesByDate(ParseExpenses(t.Expenses));
                var expTotal = expenses.Sum(e => e.Amount);
                var balance = t.AdvanceAmount - expTotal;
                grandTotalAdvance += t.AdvanceAmount;
                grandTotalExpenses += expTotal;

                var vehicleLabel = t.Vehicle != null
                    ? $"{t.Vehicle.Brand} {t.Vehicle.Model} ({t.Vehicle.Plate})"
                    : "";

                // Linha principal da Viagem
                sheet.Cell(rowIdx, 1).Value = t.Id;
                sheet.Cell(rowIdx, 2).Value = t.Destination ?? "";
                sheet.Cell(rowIdx, 3).Value = t.StartDate.ToString("dd/MM/yyyy");
                sheet.Cell(rowIdx, 4).Value = t.EndDate.HasValue ? t.EndDate.Value.ToString("dd/MM/yyyy") : "";
                sheet.Cell(rowIdx, 5).Value = t.Employee?.Name ?? "";
                sheet.Cell(rowIdx, 6).Value = vehicleLabel;
                sheet.Cell(rowIdx, 7).Value = Convert.ToDouble(t.AdvanceAmount);
                sheet.Cell(rowIdx, 7).Style.NumberFormat.Format = "#,##0.00";
                sheet.Cell(rowIdx, 8).Value = Convert.ToDouble(expTotal);
                sheet.Cell(rowIdx, 8).Style.NumberFormat.Format = "#,##0.00";
                sheet.Cell(rowIdx, 9).Value = Convert.ToDouble(balance);
                sheet.Cell(rowIdx, 9).Style.NumberFormat.Format = "#,##0.00";

                var travelRowRange = sheet.Range(rowIdx, 1, rowIdx, 9);
                travelRowRange.Style.Font.Bold = true;
                travelRowRange.Style.Fill.BackgroundColor = ClosedXML.Excel.XLColor.FromHtml("#ECFDF5");
                travelRowRange.Style.Border.TopBorder = ClosedXML.Excel.XLBorderStyleValues.Thin;
                travelRowRange.Style.Border.BottomBorder = ClosedXML.Excel.XLBorderStyleValues.Thin;
                rowIdx++;

                // Linhas dos Gastos Adicionados da viagem
                if (expenses.Count > 0)
                {
                    sheet.Cell(rowIdx, 2).Value = "   ↳ Data do Gasto";
                    sheet.Cell(rowIdx, 3).Value = "Tipo de Documento";
                    sheet.Cell(rowIdx, 4).Value = "Descrição do Gasto";
                    sheet.Cell(rowIdx, 8).Value = "Valor do Gasto (R$)";
                    var subHeaderRange = sheet.Range(rowIdx, 1, rowIdx, 9);
                    subHeaderRange.Style.Font.Italic = true;
                    subHeaderRange.Style.Font.Bold = true;
                    subHeaderRange.Style.Font.FontColor = ClosedXML.Excel.XLColor.FromHtml("#475569");
                    subHeaderRange.Style.Fill.BackgroundColor = ClosedXML.Excel.XLColor.FromHtml("#F8FAFC");
                    rowIdx++;

                    foreach (var exp in expenses)
                    {
                        var dateStr = exp.Date == DateTime.MinValue ? "—" : exp.Date.ToString("dd/MM/yyyy");
                        var docType = string.IsNullOrWhiteSpace(exp.DocumentType) ? "—" : exp.DocumentType;

                        sheet.Cell(rowIdx, 2).Value = $"   ↳ {dateStr}";
                        sheet.Cell(rowIdx, 3).Value = docType;
                        sheet.Cell(rowIdx, 4).Value = exp.Description ?? "";
                        sheet.Cell(rowIdx, 8).Value = Convert.ToDouble(exp.Amount);
                        sheet.Cell(rowIdx, 8).Style.NumberFormat.Format = "#,##0.00";
                        rowIdx++;
                    }
                }
                else
                {
                    sheet.Cell(rowIdx, 2).Value = "   ↳ Nenhum gasto adicionado";
                    sheet.Cell(rowIdx, 2).Style.Font.Italic = true;
                    sheet.Cell(rowIdx, 2).Style.Font.FontColor = ClosedXML.Excel.XLColor.FromHtml("#94A3B8");
                    rowIdx++;
                }

                // Linha em branco para separar visualmente uma viagem da próxima
                rowIdx++;
            }

            var excelReimbursements = await GetFilteredPendingReimbursementsAsync(
                startDate, endDate, vehicleId, destination, employeeId, travels.Select(t => t.Id).ToList(), hasSelectedIds);
            var grandTotalReimbursements = excelReimbursements.Sum(r => r.Amount);

            if (excelReimbursements.Count > 0)
            {
                sheet.Cell(rowIdx, 1).Value = "REEMBOLSOS EXTRAS DO FUNCIONÁRIO (A REEMBOLSAR)";
                var reimbTitleRange = sheet.Range(rowIdx, 1, rowIdx, 9);
                reimbTitleRange.Merge();
                reimbTitleRange.Style.Font.Bold = true;
                reimbTitleRange.Style.Font.FontColor = ClosedXML.Excel.XLColor.White;
                reimbTitleRange.Style.Fill.BackgroundColor = ClosedXML.Excel.XLColor.FromHtml("#DC2626");
                rowIdx++;

                sheet.Cell(rowIdx, 2).Value = "Data";
                sheet.Cell(rowIdx, 3).Value = "Viagem";
                sheet.Cell(rowIdx, 4).Value = "Descrição";
                sheet.Cell(rowIdx, 5).Value = "Funcionário";
                sheet.Cell(rowIdx, 8).Value = "Valor (R$)";
                var reimbHeaderRange = sheet.Range(rowIdx, 1, rowIdx, 9);
                reimbHeaderRange.Style.Font.Bold = true;
                reimbHeaderRange.Style.Fill.BackgroundColor = ClosedXML.Excel.XLColor.FromHtml("#FEF2F2");
                rowIdx++;

                foreach (var reimb in excelReimbursements)
                {
                    sheet.Cell(rowIdx, 2).Value = reimb.Date.ToString("dd/MM/yyyy");
                    sheet.Cell(rowIdx, 3).Value = reimb.Travel != null ? $"#{reimb.Travel.Id} - {reimb.Travel.Destination}" : "Avulso";
                    sheet.Cell(rowIdx, 4).Value = reimb.Description;
                    sheet.Cell(rowIdx, 5).Value = reimb.Employee?.Name ?? "";
                    sheet.Cell(rowIdx, 8).Value = Convert.ToDouble(reimb.Amount);
                    sheet.Cell(rowIdx, 8).Style.NumberFormat.Format = "#,##0.00";
                    rowIdx++;
                }

                sheet.Cell(rowIdx, 2).Value = $"Subtotal Reembolsos Extras ({excelReimbursements.Count})";
                sheet.Cell(rowIdx, 8).Value = Convert.ToDouble(grandTotalReimbursements);
                sheet.Cell(rowIdx, 8).Style.NumberFormat.Format = "#,##0.00";
                var reimbSubRange = sheet.Range(rowIdx, 1, rowIdx, 9);
                reimbSubRange.Style.Font.Bold = true;
                reimbSubRange.Style.Fill.BackgroundColor = ClosedXML.Excel.XLColor.FromHtml("#FEE2E2");
                rowIdx += 2;
            }

            // Linha de Total Geral (Viagens)
            sheet.Cell(rowIdx, 2).Value = $"TOTAL GERAL ({travels.Count} viagens)";
            sheet.Cell(rowIdx, 7).Value = Convert.ToDouble(grandTotalAdvance);
            sheet.Cell(rowIdx, 7).Style.NumberFormat.Format = "#,##0.00";
            sheet.Cell(rowIdx, 8).Value = Convert.ToDouble(grandTotalExpenses);
            sheet.Cell(rowIdx, 8).Style.NumberFormat.Format = "#,##0.00";
            sheet.Cell(rowIdx, 9).Value = Convert.ToDouble(grandTotalAdvance - grandTotalExpenses);
            sheet.Cell(rowIdx, 9).Style.NumberFormat.Format = "#,##0.00";

            var totalRange = sheet.Range(rowIdx, 1, rowIdx, 9);
            totalRange.Style.Font.Bold = true;
            totalRange.Style.Fill.BackgroundColor = ClosedXML.Excel.XLColor.FromHtml("#D1FAE5");
            totalRange.Style.Border.TopBorder = ClosedXML.Excel.XLBorderStyleValues.Medium;

            sheet.Columns().AdjustToContents();

            using var stream = new MemoryStream();
            workbook.SaveAs(stream);
            return File(stream.ToArray(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                $"relatorio_total_viagens_{DateTime.UtcNow:yyyyMMdd}.xlsx");
        }

        [HttpGet("pdf/travels")]
        [RequirePermission("reports:read")]
        public async Task<IActionResult> GetTravelsTotalPdf(
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate,
            [FromQuery] int? vehicleId,
            [FromQuery] string? destination,
            [FromQuery] int? employeeId = null,
            [FromQuery] string? status = null,
            [FromQuery] string? travelIds = null)
        {
            var hasSelectedIds = ParseTravelIds(travelIds).Count > 0;
            var baseQuery = await BuildTravelsQueryAsync(startDate, endDate, vehicleId, destination, employeeId, status, travelIds);
            var travels = await baseQuery
                .OrderByDescending(t => t.StartDate)
                .ThenByDescending(t => t.Id)
                .ToListAsync();

            var reimbursements = await GetFilteredPendingReimbursementsAsync(
                startDate, endDate, vehicleId, destination, employeeId, travels.Select(t => t.Id).ToList(), hasSelectedIds);

            if (travels.Count == 0 && reimbursements.Count == 0)
                return NotFound(new { message = "Nenhuma viagem ou reembolso encontrado para os filtros informados." });

            var filterLabels = await BuildFilterSummaryLabelsAsync(startDate, endDate, vehicleId, destination, employeeId, status);

            var totalAdvance = travels.Sum(t => t.AdvanceAmount);
            var totalExpenses = travels.Sum(t => ParseExpenses(t.Expenses).Sum(e => e.Amount));
            var totalReimbursements = reimbursements.Sum(r => r.Amount);

            QuestPDF.Settings.License = LicenseType.Community;

            var companyCfg = _context.Configurations.FirstOrDefault();
            var logoBytes = TryLoadReportLogoBytes(companyCfg);
            var companyName = string.IsNullOrWhiteSpace(companyCfg?.CompanyName)
                ? "SINO - Consultoria e Informática LTDA"
                : companyCfg!.CompanyName;
            var reportTitle = "Relatório Consolidado de Viagens";

            var document = Document.Create(container =>
            {
                container.Page(page =>
                {
                    page.Size(PageSizes.A4);
                    page.Margin(1.5f, Unit.Centimetre);
                    page.PageColor(Colors.White);
                    page.DefaultTextStyle(x => x.FontSize(10));

                    page.Header().Column(headerCol =>
                    {
                        headerCol.Item().Row(row =>
                        {
                            if (logoBytes != null && logoBytes.Length > 0)
                            {
                                try
                                {
                                    row.ConstantItem(44).Height(44).Image(logoBytes).FitArea();
                                    row.ConstantItem(12);
                                }
                                catch
                                {
                                    row.ConstantItem(44).Placeholder();
                                    row.ConstantItem(12);
                                }
                            }

                            row.RelativeItem().AlignMiddle().Column(titleCol =>
                            {
                                titleCol.Item().Text(companyName).Bold().FontSize(12).FontColor(Colors.Grey.Darken3);
                                titleCol.Item().Text(reportTitle).FontSize(9).FontColor(Colors.Grey.Darken1);
                            });

                            row.RelativeItem().AlignRight().AlignMiddle().Column(metaCol =>
                            {
                                metaCol.Item().Text("RELATÓRIO CONSOLIDADO").Bold().FontSize(10).FontColor(ReportAccentGreen);
                                metaCol.Item().Text($"Gerado em: {DateTime.Now:dd/MM/yyyy}").FontSize(8).FontColor(Colors.Grey.Darken1);
                            });
                        });
                        headerCol.Item().PaddingTop(6).LineHorizontal(1f).LineColor(Colors.Grey.Lighten2);
                    });

                    page.Content().Column(col =>
                    {
                        col.Spacing(12);

                        // Widgets de totais consolidados
                        col.Item().Background(Color.FromHex("#F8FAFC")).BorderLeft(4).BorderColor(ReportAccentGreen).Padding(12).Column(banner =>
                        {
                            banner.Spacing(6);
                            banner.Item().Text("Resumo Consolidado").Bold().FontSize(11).FontColor(Colors.Grey.Darken4);

                            banner.Item().Row(filterRow =>
                            {
                                filterRow.RelativeItem().Column(cLeft =>
                                {
                                    cLeft.Spacing(2);
                                    cLeft.Item().Text(t =>
                                    {
                                        t.Span("Período: ").FontColor(Colors.Grey.Darken1).FontSize(9);
                                        t.Span(filterLabels.PeriodLabel).SemiBold().FontColor(Colors.Grey.Darken4).FontSize(9);
                                    });
                                    cLeft.Item().Text(t =>
                                    {
                                        t.Span("Destino pesquisado: ").FontColor(Colors.Grey.Darken1).FontSize(9);
                                        t.Span(filterLabels.DestinationLabel).SemiBold().FontColor(Colors.Grey.Darken4).FontSize(9);
                                    });
                                });
                                filterRow.RelativeItem().Column(cRight =>
                                {
                                    cRight.Spacing(2);
                                    cRight.Item().Text(t =>
                                    {
                                        t.Span("Funcionário: ").FontColor(Colors.Grey.Darken1).FontSize(9);
                                        t.Span(filterLabels.EmployeeLabel).SemiBold().FontColor(Colors.Grey.Darken4).FontSize(9);
                                    });
                                    cRight.Item().Text(t =>
                                    {
                                        t.Span("Veículo: ").FontColor(Colors.Grey.Darken1).FontSize(9);
                                        t.Span(filterLabels.VehicleLabel).SemiBold().FontColor(Colors.Grey.Darken4).FontSize(9);
                                        t.Span("  |  Status: ").FontColor(Colors.Grey.Darken1).FontSize(9);
                                        t.Span(filterLabels.StatusLabel).SemiBold().FontColor(Colors.Grey.Darken4).FontSize(9);
                                    });
                                });
                            });

                            banner.Item().PaddingTop(4).LineHorizontal(1f).LineColor(Colors.Grey.Lighten3);
                            
                            banner.Item().Row(totals =>
                            {
                                totals.RelativeItem().Background(Color.FromHex("#F1F5F9")).Padding(6).Column(w =>
                                {
                                    w.Item().AlignCenter().Text("Total Viagens").FontSize(8).FontColor(Colors.Grey.Darken1);
                                    w.Item().AlignCenter().Text($"{travels.Count}").Bold().FontSize(11).FontColor(Colors.Grey.Darken3);
                                });
                                
                                totals.ConstantItem(10);

                                totals.RelativeItem().Background(Color.FromHex("#F1F5F9")).Padding(6).Column(w =>
                                {
                                    w.Item().AlignCenter().Text("Total Adiantamentos").FontSize(8).FontColor(Colors.Grey.Darken1);
                                    w.Item().AlignCenter().Text($"R$ {totalAdvance:N2}").Bold().FontSize(11).FontColor(Colors.Grey.Darken3);
                                });
                                
                                totals.ConstantItem(10);
                                
                                totals.RelativeItem().Background(Color.FromHex("#F1F5F9")).Padding(6).Column(w =>
                                {
                                    w.Item().AlignCenter().Text("Total Gastos").FontSize(8).FontColor(Colors.Grey.Darken1);
                                    w.Item().AlignCenter().Text($"R$ {totalExpenses:N2}").Bold().FontSize(11).FontColor(Colors.Grey.Darken3);
                                });

                                if (totalReimbursements > 0)
                                {
                                    totals.ConstantItem(8);
                                    totals.RelativeItem().Background(Color.FromHex("#FEF2F2")).Padding(6).Column(w =>
                                    {
                                        w.Item().AlignCenter().Text("A Reembolsar (Lançado)").FontSize(8).FontColor(Colors.Grey.Darken1);
                                        w.Item().AlignCenter().Text($"R$ {totalReimbursements:N2}").Bold().FontSize(11).FontColor(Colors.Red.Darken2);
                                    });
                                }
                                
                                totals.ConstantItem(8);
                                
                                var consolBalance = totalAdvance - totalExpenses;
                                var isPositive = consolBalance >= 0;
                                var saldoColor = isPositive ? Colors.Green.Darken2 : Colors.Red.Darken2;
                                var saldoBg = isPositive ? Color.FromHex("#ECFDF5") : Color.FromHex("#FEF2F2");
                                totals.RelativeItem().Background(saldoBg).Padding(6).Column(w =>
                                {
                                    w.Item().AlignCenter().Text(isPositive ? "Saldo Viagens (Devolver)" : "Saldo Viagens (Reembolsar)").FontSize(8).FontColor(Colors.Grey.Darken1);
                                    w.Item().AlignCenter().Text($"R$ {Math.Abs(consolBalance):N2}").Bold().FontSize(11).FontColor(saldoColor);
                                });
                            });
                        });

                        // Tabela consolidada
                        if (travels.Count > 0)
                        {
                        col.Item().Table(table =>
                        {
                            table.ColumnsDefinition(c =>
                            {
                                c.RelativeColumn(0.75f); // ID
                                c.RelativeColumn(2.45f); // Destino
                                c.RelativeColumn(2.15f); // Funcionário
                                c.RelativeColumn(1.65f); // Início
                                c.RelativeColumn(1.9f);  // Gastos
                                c.RelativeColumn(2.0f);  // Saldo
                            });

                            table.Header(h =>
                            {
                                var headerBg = Color.FromHex("#ECFDF5");
                                h.Cell().Background(headerBg).BorderBottom(1).BorderColor(ReportAccentGreen)
                                    .Padding(6).Text("ID").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                                h.Cell().Background(headerBg).BorderBottom(1).BorderColor(ReportAccentGreen)
                                    .Padding(6).Text("Destino").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                                h.Cell().Background(headerBg).BorderBottom(1).BorderColor(ReportAccentGreen)
                                    .Padding(6).Text("Funcionário").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                                h.Cell().Background(headerBg).BorderBottom(1).BorderColor(ReportAccentGreen)
                                    .Padding(6).Text("Início").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                                h.Cell().Background(headerBg).BorderBottom(1).BorderColor(ReportAccentGreen)
                                    .Padding(6).Text(text =>
                                    {
                                        text.AlignRight();
                                        text.Span("Gastos").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                                    });
                                h.Cell().Background(headerBg).BorderBottom(1).BorderColor(ReportAccentGreen)
                                    .Padding(6).Text(text =>
                                    {
                                        text.AlignRight();
                                        text.Span("Saldo").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                                    });
                            });

                            var isEven = false;
                            foreach (var t in travels)
                            {
                                var exp = ParseExpenses(t.Expenses).Sum(e => e.Amount);
                                var travelBalance = t.AdvanceAmount - exp;
                                var rowBg = isEven ? Color.FromHex("#F9FAFB") : Colors.White;
                                isEven = !isEven;

                                var balColor = travelBalance >= 0 ? Colors.Green.Darken2 : Colors.Red.Darken2;

                                table.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6).Text(t.Id.ToString()).FontSize(9).FontColor(Colors.Grey.Darken3);
                                table.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6).Text(t.Destination ?? "—").FontSize(9).FontColor(Colors.Grey.Darken3);
                                table.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6).Text(t.Employee?.Name ?? "—").FontSize(9).FontColor(Colors.Grey.Darken3);
                                table.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6).Text(t.StartDate.ToString("dd/MM/yyyy")).FontSize(9).FontColor(Colors.Grey.Darken3);
                                table.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6)
                                    .Text(text =>
                                    {
                                        text.AlignRight();
                                        text.Span($"R$ {exp:N2}").FontSize(9).FontColor(Colors.Grey.Darken3);
                                    });
                                table.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6)
                                    .Text(text =>
                                    {
                                        text.AlignRight();
                                        text.Span($"R$ {travelBalance:N2}").FontSize(9).Bold().FontColor(balColor);
                                    });
                            }

                            // Rodapé da tabela com Totais
                            var totalBg = Color.FromHex("#F1F5F9");
                            table.Cell().Background(totalBg).Padding(6).Text("");
                            table.Cell().Background(totalBg).Padding(6).Text("");
                            table.Cell().Background(totalBg).Padding(6).Text("TOTAL").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                            table.Cell().Background(totalBg).Padding(6).Text("");
                            table.Cell().Background(totalBg).Padding(6)
                                .Text(text =>
                                {
                                    text.AlignRight();
                                    text.Span($"R$ {totalExpenses:N2}").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                                });
                            
                            var consolBalanceFinal = totalAdvance - totalExpenses;
                            var finalBalColor = consolBalanceFinal >= 0 ? Colors.Green.Darken2 : Colors.Red.Darken2;
                            table.Cell().Background(totalBg).Padding(6)
                                .Text(text =>
                                {
                                    text.AlignRight();
                                    text.Span($"R$ {consolBalanceFinal:N2}").Bold().FontSize(9).FontColor(finalBalColor);
                                });
                        });
                        }

                        if (reimbursements.Count > 0)
                        {
                            col.Item().PaddingTop(4).Text("Reembolsos Extras do Funcionário (A Reembolsar)")
                                .Bold().FontSize(10).FontColor(Colors.Grey.Darken4);

                            col.Item().Table(rTable =>
                            {
                                rTable.ColumnsDefinition(c =>
                                {
                                    c.RelativeColumn(1.6f); // Data
                                    c.RelativeColumn(2.1f); // Funcionário
                                    c.RelativeColumn(2.0f); // Viagem
                                    c.RelativeColumn(3.3f); // Descrição
                                    c.RelativeColumn(1.8f); // Valor
                                });

                                rTable.Header(h =>
                                {
                                    var headerBg = Color.FromHex("#FEF2F2");
                                    h.Cell().Background(headerBg).BorderBottom(1).BorderColor(Colors.Red.Medium)
                                        .Padding(6).Text("Data").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                                    h.Cell().Background(headerBg).BorderBottom(1).BorderColor(Colors.Red.Medium)
                                        .Padding(6).Text("Funcionário").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                                    h.Cell().Background(headerBg).BorderBottom(1).BorderColor(Colors.Red.Medium)
                                        .Padding(6).Text("Viagem").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                                    h.Cell().Background(headerBg).BorderBottom(1).BorderColor(Colors.Red.Medium)
                                        .Padding(6).Text("Descrição").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                                    h.Cell().Background(headerBg).BorderBottom(1).BorderColor(Colors.Red.Medium)
                                        .Padding(6).Text(text =>
                                        {
                                            text.AlignRight();
                                            text.Span("Valor").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                                        });
                                });

                                var isEvenR = false;
                                foreach (var r in reimbursements)
                                {
                                    var rBg = isEvenR ? Color.FromHex("#F9FAFB") : Colors.White;
                                    isEvenR = !isEvenR;
                                    var travelLabel = r.Travel != null ? $"#{r.Travel.Id} - {r.Travel.Destination}" : "Avulso";

                                    rTable.Cell().Background(rBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6).Text(r.Date.ToString("dd/MM/yyyy")).FontSize(9).FontColor(Colors.Grey.Darken3);
                                    rTable.Cell().Background(rBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6).Text(r.Employee?.Name ?? "—").FontSize(9).FontColor(Colors.Grey.Darken3);
                                    rTable.Cell().Background(rBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6).Text(travelLabel).FontSize(9).FontColor(Colors.Grey.Darken3);
                                    rTable.Cell().Background(rBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6).Text(r.Description ?? "").FontSize(9).FontColor(Colors.Grey.Darken3);
                                    rTable.Cell().Background(rBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6)
                                        .Text(text =>
                                        {
                                            text.AlignRight();
                                            text.Span($"R$ {r.Amount:N2}").FontSize(9).Bold().FontColor(Colors.Red.Darken2);
                                        });
                                }

                                var rTotalBg = Color.FromHex("#FEE2E2");
                                rTable.Cell().Background(rTotalBg).Padding(6).Text("");
                                rTable.Cell().Background(rTotalBg).Padding(6).Text("");
                                rTable.Cell().Background(rTotalBg).Padding(6).Text("");
                                rTable.Cell().Background(rTotalBg).Padding(6).Text("TOTAL REEMBOLSOS EXTRAS").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                                rTable.Cell().Background(rTotalBg).Padding(6)
                                    .Text(text =>
                                    {
                                        text.AlignRight();
                                        text.Span($"R$ {totalReimbursements:N2}").Bold().FontSize(9).FontColor(Colors.Red.Darken2);
                                    });
                            });
                        }
                    });

                    page.Footer().Column(footer =>
                    {
                        footer.Item().AlignCenter().Text(ReportCopyrightFooter).FontSize(7);
                        footer.Item().PaddingTop(2).AlignRight().Text($"Gerado em: {DateTime.Now:dd/MM/yyyy HH:mm}").FontSize(8);
                    });
                });
            });

            using var stream = new MemoryStream();
            document.GeneratePdf(stream);
            return File(stream.ToArray(), "application/pdf", $"relatorio_total_viagens_{DateTime.UtcNow:yyyyMMdd}.pdf");
        }

        public class BulkReportRequest
        {
            public List<int> Ids { get; set; } = new();
        }

        private const string ReportAccentGreen = "#059669";

        private byte[]? TryLoadReportLogoBytes(Configuration? companyCfg)
        {
            var root = _env.WebRootPath ?? Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
            string? candidate = companyCfg?.ReportLogo;
            if (!string.IsNullOrWhiteSpace(candidate) && candidate.StartsWith("/"))
                candidate = candidate.TrimStart('/');

            var logoPath = string.IsNullOrWhiteSpace(candidate)
                ? Path.Combine(root, "logo.png")
                : Path.Combine(root, candidate);

            return System.IO.File.Exists(logoPath) ? System.IO.File.ReadAllBytes(logoPath) : null;
        }

        private static void ComposeAccountabilityPdfPage(
            PageDescriptor page,
            Travel travel,
            Configuration? companyCfg,
            byte[]? logoBytes,
            List<SimpleExpense> expenses,
            decimal totalExpenses,
            decimal balance,
            List<EmployeeReimbursement>? reimbursements = null)
        {
            var companyName = string.IsNullOrWhiteSpace(companyCfg?.CompanyName)
                ? "SINO - Consultoria e Informática LTDA"
                : companyCfg!.CompanyName;
            var reportTitle = string.IsNullOrWhiteSpace(companyCfg?.ReportTitle)
                ? "Controle de gastos de viagens"
                : companyCfg!.ReportTitle;
            var endDateStr = travel.EndDate.HasValue
                ? travel.EndDate.Value.ToString("dd/MM/yyyy")
                : "—";
            var periodStr = $"{travel.StartDate:dd/MM/yyyy} até {endDateStr}";
            var employeeName = travel.Employee?.Name ?? "—";
            var vehicleText = travel.Vehicle != null
                ? $"{travel.Vehicle.Brand} {travel.Vehicle.Model} ({travel.Vehicle.Plate})"
                : "";

            page.Size(PageSizes.A4);
            page.Margin(1.5f, Unit.Centimetre);
            page.PageColor(Colors.White);
            page.DefaultTextStyle(x => x.FontSize(10));

            page.Header().Column(headerCol =>
            {
                headerCol.Item().Row(row =>
                {
                    if (logoBytes != null && logoBytes.Length > 0)
                    {
                        try
                        {
                            row.ConstantItem(44).Height(44).Image(logoBytes).FitArea();
                            row.ConstantItem(12);
                        }
                        catch
                        {
                            row.ConstantItem(44).Placeholder();
                            row.ConstantItem(12);
                        }
                    }

                    row.RelativeItem().AlignMiddle().Column(titleCol =>
                    {
                        titleCol.Item().Text(companyName).Bold().FontSize(12).FontColor(Colors.Grey.Darken3);
                        titleCol.Item().Text(reportTitle).FontSize(9).FontColor(Colors.Grey.Darken1);
                    });

                    row.RelativeItem().AlignRight().AlignMiddle().Column(metaCol =>
                    {
                        metaCol.Item().Text("PRESTAÇÃO DE CONTAS").Bold().FontSize(10).FontColor(ReportAccentGreen);
                        metaCol.Item().Text($"Gerado em: {DateTime.Now:dd/MM/yyyy}").FontSize(8).FontColor(Colors.Grey.Darken1);
                    });
                });
                headerCol.Item().PaddingTop(6).LineHorizontal(1f).LineColor(Colors.Grey.Lighten2);
            });

            page.Content().Column(col =>
            {
                col.Spacing(12);

                // Card de informações da viagem
                col.Item().Background(Color.FromHex("#F8FAFC")).BorderLeft(4).BorderColor(ReportAccentGreen).Padding(12).Column(banner =>
                {
                    banner.Spacing(6);
                    banner.Item().Text("Informações da Viagem").Bold().FontSize(11).FontColor(Colors.Grey.Darken4);
                    
                    banner.Item().Row(detailsRow =>
                    {
                        detailsRow.RelativeItem().Column(cLeft =>
                        {
                            cLeft.Spacing(3);
                            cLeft.Item().Text(t =>
                            {
                                t.Span("Funcionário: ").FontColor(Colors.Grey.Darken1).FontSize(9);
                                t.Span(employeeName).SemiBold().FontColor(Colors.Grey.Darken4).FontSize(9);
                            });
                            if (!string.IsNullOrWhiteSpace(vehicleText))
                            {
                                cLeft.Item().Text(t =>
                                {
                                    t.Span("Veículo: ").FontColor(Colors.Grey.Darken1).FontSize(9);
                                    t.Span(vehicleText).SemiBold().FontColor(Colors.Grey.Darken4).FontSize(9);
                                });
                            }
                        });
                        
                        detailsRow.RelativeItem().Column(cRight =>
                        {
                            cRight.Spacing(3);
                            cRight.Item().Text(t =>
                            {
                                t.Span("Destino: ").FontColor(Colors.Grey.Darken1).FontSize(9);
                                t.Span(travel.Destination ?? "—").SemiBold().FontColor(Colors.Grey.Darken4).FontSize(9);
                            });
                            cRight.Item().Text(t =>
                            {
                                t.Span("Período: ").FontColor(Colors.Grey.Darken1).FontSize(9);
                                t.Span(periodStr).SemiBold().FontColor(Colors.Grey.Darken4).FontSize(9);
                            });
                        });
                    });

                    banner.Item().PaddingTop(4).LineHorizontal(1f).LineColor(Colors.Grey.Lighten3);
                    
                    // Widgets de totais
                    banner.Item().PaddingTop(4).Row(totals =>
                    {
                        totals.RelativeItem().Background(Color.FromHex("#F1F5F9")).Padding(6).Column(w =>
                        {
                            w.Item().AlignCenter().Text("Adiantamento").FontSize(8).FontColor(Colors.Grey.Darken1);
                            w.Item().AlignCenter().Text($"R$ {travel.AdvanceAmount:N2}").Bold().FontSize(11).FontColor(Colors.Grey.Darken3);
                        });
                        
                        totals.ConstantItem(10);
                        
                        totals.RelativeItem().Background(Color.FromHex("#F1F5F9")).Padding(6).Column(w =>
                        {
                            w.Item().AlignCenter().Text("Total Gastos").FontSize(8).FontColor(Colors.Grey.Darken1);
                            w.Item().AlignCenter().Text($"R$ {totalExpenses:N2}").Bold().FontSize(11).FontColor(Colors.Grey.Darken3);
                        });

                        var totalReimbursements = reimbursements?.Sum(r => r.Amount) ?? 0m;
                        if (totalReimbursements > 0)
                        {
                            totals.ConstantItem(8);
                            totals.RelativeItem().Background(Color.FromHex("#FEF2F2")).Padding(6).Column(w =>
                            {
                                w.Item().AlignCenter().Text("A Reembolsar (Lançado)").FontSize(8).FontColor(Colors.Grey.Darken1);
                                w.Item().AlignCenter().Text($"R$ {totalReimbursements:N2}").Bold().FontSize(11).FontColor(Colors.Red.Darken2);
                            });
                        }
                        
                        totals.ConstantItem(8);
                        
                        var isPositive = balance >= 0;
                        var saldoColor = isPositive ? Colors.Green.Darken2 : Colors.Red.Darken2;
                        var saldoBg = isPositive ? Color.FromHex("#ECFDF5") : Color.FromHex("#FEF2F2");
                        totals.RelativeItem().Background(saldoBg).Padding(6).Column(w =>
                        {
                            w.Item().AlignCenter().Text(isPositive ? "Saldo a Devolver" : "Saldo a Reembolsar").FontSize(8).FontColor(Colors.Grey.Darken1);
                            w.Item().AlignCenter().Text($"R$ {Math.Abs(balance):N2}").Bold().FontSize(11).FontColor(saldoColor);
                        });
                    });
                });

                if (!string.IsNullOrWhiteSpace(travel.Observations))
                {
                    col.Item().Background(Color.FromHex("#F8FAFC")).Padding(8).Column(obsBox =>
                    {
                        obsBox.Item().Text("Observações:").Bold().FontSize(8).FontColor(Colors.Grey.Darken2);
                        obsBox.Item().Text(travel.Observations).FontSize(9).FontColor(Colors.Grey.Darken3);
                    });
                }

                // Tabela de Despesas
                col.Item().Table(table =>
                {
                    table.ColumnsDefinition(columns =>
                    {
                        columns.RelativeColumn(1.5f);  // Data — 15%
                        columns.RelativeColumn(2f);    // Categoria — 20%
                        columns.RelativeColumn(4.5f);  // Descrição — 45%
                        columns.RelativeColumn(2f);    // Valor — 20%
                    });

                    table.Header(header =>
                    {
                        var headerBg = Color.FromHex("#ECFDF5");
                        header.Cell().Background(headerBg).BorderBottom(1).BorderColor(ReportAccentGreen)
                            .Padding(6).Text("Data").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                        header.Cell().Background(headerBg).BorderBottom(1).BorderColor(ReportAccentGreen)
                            .Padding(6).Text("Categoria").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                        header.Cell().Background(headerBg).BorderBottom(1).BorderColor(ReportAccentGreen)
                            .Padding(6).Text("Descrição").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                        header.Cell().Background(headerBg).BorderBottom(1).BorderColor(ReportAccentGreen)
                            .Padding(6).Text(text =>
                            {
                                text.AlignRight();
                                text.Span("Valor").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                            });
                    });

                    if (expenses.Count == 0)
                    {
                        var rowBg = Colors.White;
                        table.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(8).Text("");
                        table.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(8).Text("");
                        table.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(8).AlignCenter().Text("Nenhuma despesa registrada").FontSize(9).Italic().FontColor(Colors.Grey.Darken1);
                        table.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(8).Text("");
                    }
                    else
                    {
                        var isEven = false;
                        foreach (var e in expenses)
                        {
                            var dateStr = e.Date == DateTime.MinValue ? "" : e.Date.ToString("dd/MM/yyyy");
                            var category = string.IsNullOrWhiteSpace(e.DocumentType) ? "—" : e.DocumentType!;
                            var rowBg = isEven ? Color.FromHex("#F9FAFB") : Colors.White;
                            isEven = !isEven;

                            table.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6).Text(dateStr).FontSize(9).FontColor(Colors.Grey.Darken3);
                            table.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6).Text(category).FontSize(9).FontColor(Colors.Grey.Darken3);
                            table.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6).Text(e.Description ?? "").FontSize(9).FontColor(Colors.Grey.Darken3);
                            table.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6)
                                .Text(text =>
                                {
                                    text.AlignRight();
                                    text.Span($"R$ {e.Amount:N2}").FontSize(9).FontColor(Colors.Grey.Darken3);
                                });
                        }

                        var totalBg = Color.FromHex("#F1F5F9");
                        table.Cell().Background(totalBg).Padding(6).Text("");
                        table.Cell().Background(totalBg).Padding(6).Text("");
                        table.Cell().Background(totalBg).Padding(6).Text("TOTAL GERAL").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                        table.Cell().Background(totalBg).Padding(6)
                            .Text(text =>
                            {
                                text.AlignRight();
                                text.Span($"R$ {totalExpenses:N2}").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                            });
                    }
                });

                if (reimbursements != null && reimbursements.Count > 0)
                {
                    var totalReimb = reimbursements.Sum(r => r.Amount);
                    col.Item().Text("Reembolsos Extras Vinculados (A Reembolsar)")
                        .Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                    col.Item().Table(rTable =>
                    {
                        rTable.ColumnsDefinition(columns =>
                        {
                            columns.RelativeColumn(1.6f); // Data
                            columns.RelativeColumn(6.4f); // Descrição
                            columns.RelativeColumn(2.0f); // Valor
                        });

                        rTable.Header(header =>
                        {
                            var headerBg = Color.FromHex("#FEF2F2");
                            header.Cell().Background(headerBg).BorderBottom(1).BorderColor(Colors.Red.Medium)
                                .Padding(6).Text("Data").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                            header.Cell().Background(headerBg).BorderBottom(1).BorderColor(Colors.Red.Medium)
                                .Padding(6).Text("Descrição").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                            header.Cell().Background(headerBg).BorderBottom(1).BorderColor(Colors.Red.Medium)
                                .Padding(6).Text(text =>
                                {
                                    text.AlignRight();
                                    text.Span("Valor").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                                });
                        });

                        var isEvenR = false;
                        foreach (var r in reimbursements)
                        {
                            var rowBg = isEvenR ? Color.FromHex("#F9FAFB") : Colors.White;
                            isEvenR = !isEvenR;
                            rTable.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6).Text(r.Date.ToString("dd/MM/yyyy")).FontSize(9).FontColor(Colors.Grey.Darken3);
                            rTable.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6).Text(r.Description ?? "").FontSize(9).FontColor(Colors.Grey.Darken3);
                            rTable.Cell().Background(rowBg).BorderBottom(1).BorderColor(Colors.Grey.Lighten3).Padding(6)
                                .Text(text =>
                                {
                                    text.AlignRight();
                                    text.Span($"R$ {r.Amount:N2}").FontSize(9).Bold().FontColor(Colors.Red.Darken2);
                                });
                        }

                        var rTotalBg = Color.FromHex("#FEE2E2");
                        rTable.Cell().Background(rTotalBg).Padding(6).Text("");
                        rTable.Cell().Background(rTotalBg).Padding(6).Text("TOTAL REEMBOLSOS EXTRAS").Bold().FontSize(9).FontColor(Colors.Grey.Darken3);
                        rTable.Cell().Background(rTotalBg).Padding(6)
                            .Text(text =>
                            {
                                text.AlignRight();
                                text.Span($"R$ {totalReimb:N2}").Bold().FontSize(9).FontColor(Colors.Red.Darken2);
                            });
                    });
                }

                // Dados bancários para devolução
                if (travel.Employee != null && (
                    !string.IsNullOrWhiteSpace(travel.Employee.BankName) || 
                    !string.IsNullOrWhiteSpace(travel.Employee.BankAgency) || 
                    !string.IsNullOrWhiteSpace(travel.Employee.BankAccount) || 
                    !string.IsNullOrWhiteSpace(travel.Employee.BankPixKey)))
                {
                    col.Item().Background(Color.FromHex("#F8FAFC")).Padding(10).Column(box =>
                    {
                        box.Spacing(4);
                        box.Item().Text("DADOS BANCÁRIOS DO FUNCIONÁRIO").Bold().FontSize(8).FontColor(Colors.Grey.Darken2);
                        box.Item().Row(bankRow =>
                        {
                            bankRow.RelativeItem().Text(txt => { txt.Span("Banco: ").FontColor(Colors.Grey.Darken1).FontSize(9); txt.Span(travel.Employee.BankName ?? "—").SemiBold().FontSize(9); });
                            bankRow.RelativeItem().Text(txt => { txt.Span("Agência: ").FontColor(Colors.Grey.Darken1).FontSize(9); txt.Span(travel.Employee.BankAgency ?? "—").SemiBold().FontSize(9); });
                            bankRow.RelativeItem().Text(txt => { txt.Span("Conta: ").FontColor(Colors.Grey.Darken1).FontSize(9); txt.Span(travel.Employee.BankAccount ?? "—").SemiBold().FontSize(9); });
                            bankRow.RelativeItem().Text(txt => { txt.Span("PIX: ").FontColor(Colors.Grey.Darken1).FontSize(9); txt.Span(travel.Employee.BankPixKey ?? "—").SemiBold().FontSize(9); });
                        });
                    });
                }

                // Assinaturas
                col.Item().PaddingTop(16).Row(sig =>
                {
                    sig.RelativeItem().Column(left =>
                    {
                        left.Item().LineHorizontal(0.5f).LineColor(Colors.Grey.Medium);
                        left.Item().PaddingTop(4).AlignCenter().Text("Assinatura do Funcionário").FontSize(8).FontColor(Colors.Grey.Darken2);
                    });
                    sig.ConstantItem(40);
                    sig.RelativeItem().Column(right =>
                    {
                        right.Item().LineHorizontal(0.5f).LineColor(Colors.Grey.Medium);
                        right.Item().PaddingTop(4).AlignCenter().Text("Assinatura do Aprovador").FontSize(8).FontColor(Colors.Grey.Darken2);
                    });
                });
            });

            page.Footer().Column(footer =>
            {
                footer.Item().AlignCenter().Text(ReportCopyrightFooter).FontSize(7);
                footer.Item().PaddingTop(2).AlignRight().Text($"Gerado em: {DateTime.Now:dd/MM/yyyy HH:mm}").FontSize(8);
            });
        }

        [HttpPost("pdf/bulk")]
        [RequirePermission("reports:read")]
        public async Task<IActionResult> GetBulkTravelPdf([FromBody] BulkReportRequest request, [FromQuery] bool includeAttachments = false, [FromQuery] string? expenseSort = "asc")
        {
            if (request.Ids == null || request.Ids.Count == 0)
                return BadRequest(new { message = "Informe ao menos uma viagem." });

            var ids = request.Ids.Distinct().ToList();
            var bulkQuery = _context.Travels
                .Include(t => t.Employee)
                .Include(t => t.Vehicle)
                .Where(t => ids.Contains(t.Id))
                .AsQueryable();

            var bulkPermsClaim = User.FindFirst("permissions")?.Value ?? "[]";
            var bulkPerms = JsonSerializer.Deserialize<string[]>(bulkPermsClaim) ?? Array.Empty<string>();
            if (!bulkPerms.Contains("root:access") && !bulkPerms.Contains("travels:read_all"))
            {
                var uidClaim = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
                var uid = int.TryParse(uidClaim, out var parsedUid) ? parsedUid : 0;
                var emp = await _context.Employees.FirstOrDefaultAsync(e => e.UserId == uid);
                if (emp == null) return Forbid();
                bulkQuery = bulkQuery.Where(t => t.EmployeeId == emp.Id);
            }

            var travels = await bulkQuery
                .OrderBy(t => t.StartDate)
                .ToListAsync();

            if (travels.Count == 0) return NotFound();

            var companyCfg = await _context.Configurations.FirstOrDefaultAsync();
            var logoBytes = TryLoadReportLogoBytes(companyCfg);

            var isDescBulkSort = string.Equals(expenseSort, "desc", StringComparison.OrdinalIgnoreCase);
            var bulkReimbursementsList = await _context.EmployeeReimbursements
                .Where(r => r.TravelId.HasValue && ids.Contains(r.TravelId.Value) && r.Status == "pending")
                .ToListAsync();
            var bulkReimbByTravel = bulkReimbursementsList
                .GroupBy(r => r.TravelId!.Value)
                .ToDictionary(
                    g => g.Key,
                    g => isDescBulkSort
                        ? g.OrderByDescending(x => x.Date).ThenByDescending(x => x.Id).ToList()
                        : g.OrderBy(x => x.Date).ThenBy(x => x.Id).ToList()
                );

            QuestPDF.Settings.License = LicenseType.Community;
            var document = Document.Create(container =>
            {
                foreach (var travel in travels)
                {
                    var expenses = SortExpensesByDate(ParseExpenses(travel.Expenses), expenseSort);
                    var totalExpenses = expenses.Sum(e => e.Amount);
                    var travelReimbs = bulkReimbByTravel.TryGetValue(travel.Id, out var rList)
                        ? rList
                        : new List<EmployeeReimbursement>();
                    var balance = travel.AdvanceAmount - totalExpenses;

                    container.Page(page =>
                    {
                        ComposeAccountabilityPdfPage(page, travel, companyCfg, logoBytes, expenses, totalExpenses, balance, travelReimbs);
                    });

                    if (includeAttachments)
                    {
                        var expensesWithAttachments = expenses
                            .Where(e => !string.IsNullOrEmpty(e.AttachmentName) && !string.IsNullOrEmpty(e.AttachmentPath))
                            .ToList();
                        foreach (var expense in expensesWithAttachments)
                        {
                            container.Page(page =>
                            {
                                page.Size(PageSizes.A4);
                                page.Margin(2, Unit.Centimetre);
                                page.Header().Column(col =>
                                {
                                    col.Item().Text($"Anexo: {expense.AttachmentName}").FontSize(14).SemiBold();
                                    col.Item().Text($"Viagem: {travel.Destination} — {travel.Employee?.Name}").FontSize(9);
                                });
                                page.Content().Column(col =>
                                {
                                    col.Item().Text($"{expense.Date:dd/MM/yyyy} — {expense.Description}: R$ {expense.Amount:N2}");
                                    try
                                    {
                                        var filePath = Path.Combine(Directory.GetCurrentDirectory(), "wwwroot", expense.AttachmentPath!.TrimStart('/'));
                                        if (System.IO.File.Exists(filePath))
                                        {
                                            var ext = Path.GetExtension(expense.AttachmentName!).ToLowerInvariant();
                                            var fileBytes = System.IO.File.ReadAllBytes(filePath);
                                            if (new[] { ".jpg", ".jpeg", ".png", ".gif" }.Contains(ext))
                                            {
                                                col.Item().PaddingTop(10).Image(fileBytes).FitArea();
                                            }
                                        }
                                    }
                                    catch { /* ignora falha de anexo */ }
                                });
                                page.Footer().AlignCenter().Text(ReportCopyrightFooter).FontSize(7);
                            });
                        }
                    }
                }
            });

            using var stream = new MemoryStream();
            document.GeneratePdf(stream);
            return File(stream.ToArray(), "application/pdf", $"prestacao_contas_{DateTime.UtcNow:yyyyMMdd}.pdf");
        }

        [HttpGet("expenses-by-destination")]
        [RequirePermission("reports:read")]
        public async Task<IActionResult> GetExpensesByDestination(
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate,
            [FromQuery] int? vehicleId = null,
            [FromQuery] string? destination = null,
            [FromQuery] int? employeeId = null,
            [FromQuery] string? status = null,
            [FromQuery] string? travelIds = null)
        {
            var query = await BuildTravelsQueryAsync(startDate, endDate, vehicleId, destination, employeeId, status, travelIds);
            var travels = await query.ToListAsync();

            var groups = travels
                .SelectMany(t => ParseExpenses(t.Expenses).Select(e => new { t.Destination, e.Amount }))
                .GroupBy(x => string.IsNullOrWhiteSpace(x.Destination) ? "(sem destino)" : x.Destination)
                .Select(g => new { Destination = g.Key, Total = g.Sum(x => x.Amount), Count = g.Count() })
                .OrderByDescending(g => g.Total)
                .ToList();

            var headers = new[] { "Destino", "Quantidade de lançamentos", "Total gastos" };
            var rows = groups.Select(g => (IReadOnlyList<object?>)new object?[] { g.Destination, g.Count, g.Total });
            var bytes = SpreadsheetExportService.BuildWorkbook("Por destino", headers, rows);
            return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                $"gastos_por_destino_{DateTime.UtcNow:yyyyMMdd}.xlsx");
        }

        [HttpGet("expenses-by-vehicle")]
        [RequirePermission("reports:read")]
        public async Task<IActionResult> GetExpensesByVehicle(
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate,
            [FromQuery] int? vehicleId = null,
            [FromQuery] string? destination = null,
            [FromQuery] int? employeeId = null,
            [FromQuery] string? status = null,
            [FromQuery] string? travelIds = null)
        {
            var query = await BuildTravelsQueryAsync(startDate, endDate, vehicleId, destination, employeeId, status, travelIds);
            var travels = await query.ToListAsync();

            var groups = travels
                .GroupBy(t => t.Vehicle != null ? $"{t.Vehicle.Brand} {t.Vehicle.Model} ({t.Vehicle.Plate})" : "(sem veículo)")
                .Select(g => new
                {
                    Vehicle = g.Key,
                    Total = g.Sum(t => ParseExpenses(t.Expenses).Sum(e => e.Amount)),
                    Travels = g.Count()
                })
                .OrderByDescending(g => g.Total)
                .ToList();

            var headers = new[] { "Veículo", "Viagens", "Total gastos" };
            var rows = groups.Select(g => (IReadOnlyList<object?>)new object?[] { g.Vehicle, g.Travels, g.Total });
            var bytes = SpreadsheetExportService.BuildWorkbook("Por veículo", headers, rows);
            return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                $"gastos_por_veiculo_{DateTime.UtcNow:yyyyMMdd}.xlsx");
        }

        [HttpGet("expenses-by-employee")]
        [RequirePermission("reports:read")]
        public async Task<IActionResult> GetExpensesByEmployee(
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate,
            [FromQuery] int? vehicleId = null,
            [FromQuery] string? destination = null,
            [FromQuery] int? employeeId = null,
            [FromQuery] string? status = null,
            [FromQuery] string? travelIds = null)
        {
            var query = await BuildTravelsQueryAsync(startDate, endDate, vehicleId, destination, employeeId, status, travelIds);
            var travels = await query.ToListAsync();

            var groups = travels
                .GroupBy(t => t.EmployeeId)
                .Select(g => new
                {
                    Employee = g.First().Employee?.Name ?? "(sem funcionário)",
                    Travels = g.Count(),
                    Advance = g.Sum(t => t.AdvanceAmount),
                    Total = g.Sum(t => ParseExpenses(t.Expenses).Sum(e => e.Amount))
                })
                .OrderByDescending(g => g.Total)
                .ToList();

            var headers = new[] { "Funcionário", "Viagens", "Adiantamentos", "Total gastos", "Saldo" };
            var rows = groups.Select(g => (IReadOnlyList<object?>)new object?[] { g.Employee, g.Travels, g.Advance, g.Total, g.Advance - g.Total });
            var bytes = SpreadsheetExportService.BuildWorkbook("Por funcionário", headers, rows);
            return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                $"gastos_por_funcionario_{DateTime.UtcNow:yyyyMMdd}.xlsx");
        }

        [HttpGet("expenses-by-type")]
        [RequirePermission("reports:read")]
        public async Task<IActionResult> GetExpensesByType(
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate,
            [FromQuery] int? vehicleId = null,
            [FromQuery] string? destination = null,
            [FromQuery] int? employeeId = null,
            [FromQuery] string? status = null,
            [FromQuery] string? travelIds = null)
        {
            var query = await BuildTravelsQueryAsync(startDate, endDate, vehicleId, destination, employeeId, status, travelIds);
            var travels = await query.ToListAsync();

            var groups = travels
                .SelectMany(t => ParseExpenses(t.Expenses))
                .GroupBy(e => string.IsNullOrWhiteSpace(e.DocumentType) ? "(sem tipo)" : e.DocumentType.Trim())
                .Select(g => new { Type = g.Key, Count = g.Count(), Total = g.Sum(e => e.Amount) })
                .OrderByDescending(g => g.Total)
                .ToList();

            var headers = new[] { "Tipo de documento", "Quantidade de lançamentos", "Total gastos" };
            var rows = groups.Select(g => (IReadOnlyList<object?>)new object?[] { g.Type, g.Count, g.Total });
            var bytes = SpreadsheetExportService.BuildWorkbook("Por tipo de documento", headers, rows);
            return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                $"gastos_por_tipo_documento_{DateTime.UtcNow:yyyyMMdd}.xlsx");
        }

        [HttpGet("expenses-by-month")]
        [RequirePermission("reports:read")]
        public async Task<IActionResult> GetExpensesByMonth(
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate,
            [FromQuery] int? vehicleId = null,
            [FromQuery] string? destination = null,
            [FromQuery] int? employeeId = null,
            [FromQuery] string? status = null,
            [FromQuery] string? travelIds = null)
        {
            var query = await BuildTravelsQueryAsync(startDate, endDate, vehicleId, destination, employeeId, status, travelIds);
            var travels = await query.ToListAsync();

            // Mês do lançamento; gasto sem data usa o início da viagem
            var groups = travels
                .SelectMany(t => ParseExpenses(t.Expenses).Select(e => new
                {
                    Date = e.Date == DateTime.MinValue ? t.StartDate : e.Date,
                    e.Amount
                }))
                .GroupBy(x => new { x.Date.Year, x.Date.Month })
                .OrderBy(g => g.Key.Year).ThenBy(g => g.Key.Month)
                .Select(g => new { Month = $"{g.Key.Month:00}/{g.Key.Year}", Count = g.Count(), Total = g.Sum(x => x.Amount) })
                .ToList();

            var headers = new[] { "Mês", "Quantidade de lançamentos", "Total gastos" };
            var rows = groups.Select(g => (IReadOnlyList<object?>)new object?[] { g.Month, g.Count, g.Total });
            var bytes = SpreadsheetExportService.BuildWorkbook("Por mês", headers, rows);
            return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                $"gastos_por_mes_{DateTime.UtcNow:yyyyMMdd}.xlsx");
        }

        [HttpGet("expenses-detailed")]
        [RequirePermission("reports:read")]
        public async Task<IActionResult> GetExpensesDetailed(
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate,
            [FromQuery] int? vehicleId = null,
            [FromQuery] string? destination = null,
            [FromQuery] int? employeeId = null,
            [FromQuery] string? status = null,
            [FromQuery] string? travelIds = null)
        {
            var query = await BuildTravelsQueryAsync(startDate, endDate, vehicleId, destination, employeeId, status, travelIds);
            var travels = await query.ToListAsync();

            var headers = new[] { "Data", "Funcionário", "Viagem", "Destino", "Veículo", "Tipo de documento", "Descrição", "Valor", "Comprovante" };
            var rows = travels
                .SelectMany(t => ParseExpenses(t.Expenses).Select(e => new { Travel = t, Expense = e }))
                .OrderBy(x => x.Expense.Date).ThenBy(x => x.Travel.Id)
                .Select(x => (IReadOnlyList<object?>)new object?[]
                {
                    x.Expense.Date == DateTime.MinValue ? null : x.Expense.Date.Date,
                    x.Travel.Employee?.Name,
                    x.Travel.Id,
                    x.Travel.Destination,
                    x.Travel.Vehicle != null ? $"{x.Travel.Vehicle.Brand} {x.Travel.Vehicle.Model} ({x.Travel.Vehicle.Plate})" : null,
                    x.Expense.DocumentType,
                    x.Expense.Description,
                    x.Expense.Amount,
                    string.IsNullOrWhiteSpace(x.Expense.AttachmentPath) ? "Não" : "Sim"
                });
            var bytes = SpreadsheetExportService.BuildWorkbook("Gastos detalhados", headers, rows);
            return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                $"gastos_detalhados_{DateTime.UtcNow:yyyyMMdd}.xlsx");
        }
    }
}