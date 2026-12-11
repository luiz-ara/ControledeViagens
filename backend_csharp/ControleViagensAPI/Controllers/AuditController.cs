using System;
using System.Text.Json;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ControleViagensAPI.Attributes;
using ControleViagensAPI.Data;
using ControleViagensAPI.Services;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace ControleViagensAPI.Controllers
{
	[ApiController]
	[Route("api/audit-logs")]
	[Authorize]
	public class AuditController : ControllerBase
	{
		private readonly ApplicationDbContext _db;
		public AuditController(ApplicationDbContext db)
		{
			_db = db;
		}

		public class AuditQuery
		{
			public int Page { get; set; } = 1;
			public int PageSize { get; set; } = 20;
			public DateTime? StartDate { get; set; }
			public DateTime? EndDate { get; set; }
			public int? UserId { get; set; }
			public string? Username { get; set; }
			public string? Action { get; set; }
			public string? Table { get; set; }
			public bool IncludeDetails { get; set; } = true;
		}

		private async Task<List<Models.AuditLog>> LoadAuditRowsAsync(AuditQuery q)
		{
			var query = _db.AuditLogs.AsNoTracking().AsQueryable();
			if (q.StartDate.HasValue) query = query.Where(a => a.CreatedAt >= DateTime.SpecifyKind(q.StartDate.Value, DateTimeKind.Utc));
			if (q.EndDate.HasValue) query = query.Where(a => a.CreatedAt <= DateTime.SpecifyKind(q.EndDate.Value, DateTimeKind.Utc));
			if (q.UserId.HasValue) query = query.Where(a => a.UserId == q.UserId);
			if (!string.IsNullOrWhiteSpace(q.Username)) query = query.Where(a => a.Username != null && a.Username.Contains(q.Username));
			if (!string.IsNullOrWhiteSpace(q.Action)) query = query.Where(a => a.Action == q.Action);
			if (!string.IsNullOrWhiteSpace(q.Table)) query = query.Where(a => a.TableName == q.Table);

			var rows = await query.OrderByDescending(a => a.CreatedAt).ToListAsync();

			var userIdsToResolve = rows
				.Where(a => a.UserId.HasValue && string.IsNullOrEmpty(a.Username))
				.Select(a => a.UserId!.Value)
				.Distinct()
				.ToList();

			if (userIdsToResolve.Any())
			{
				var users = await _db.Users
					.Where(u => userIdsToResolve.Contains(u.Id))
					.Select(u => new { u.Id, u.Username })
					.ToListAsync();
				var userNames = users.ToDictionary(u => u.Id, u => u.Username ?? $"User_{u.Id}");
				foreach (var row in rows)
				{
					if (row.UserId.HasValue && string.IsNullOrEmpty(row.Username))
						row.Username = userNames.GetValueOrDefault(row.UserId.Value, $"User_{row.UserId}");
				}
			}

			return rows;
		}

		[HttpGet]
		[RequirePermission("audit:read")]
		public async Task<IActionResult> Get([FromQuery] AuditQuery q)
		{
			if (q.Page <= 0) q.Page = 1;
			if (q.PageSize <= 0 || q.PageSize > 200) q.PageSize = 20;

			var query = _db.AuditLogs.AsNoTracking().AsQueryable();

			if (q.StartDate.HasValue)
			{
				var start = DateTime.SpecifyKind(q.StartDate.Value, DateTimeKind.Utc);
				query = query.Where(a => a.CreatedAt >= start);
			}
			if (q.EndDate.HasValue)
			{
				var end = DateTime.SpecifyKind(q.EndDate.Value, DateTimeKind.Utc);
				query = query.Where(a => a.CreatedAt <= end);
			}
			if (q.UserId.HasValue)
				query = query.Where(a => a.UserId == q.UserId);
			if (!string.IsNullOrWhiteSpace(q.Username))
				query = query.Where(a => a.Username != null && a.Username.Contains(q.Username));
			if (!string.IsNullOrWhiteSpace(q.Action))
				query = query.Where(a => a.Action == q.Action);
			if (!string.IsNullOrWhiteSpace(q.Table))
				query = query.Where(a => a.TableName == q.Table);

			var total = await query.CountAsync();
			var items = await query
				.OrderByDescending(a => a.CreatedAt)
				.Skip((q.Page - 1) * q.PageSize)
				.Take(q.PageSize)
				.ToListAsync();

			// Buscar nomes de usuários para logs que têm UserId mas não têm Username
			var userIdsToResolve = items
				.Where(a => a.UserId.HasValue && string.IsNullOrEmpty(a.Username))
				.Select(a => a.UserId.Value)
				.Distinct()
				.ToList();

			var userNames = new Dictionary<int, string>();
			if (userIdsToResolve.Any())
			{
				var users = await _db.Users
					.Where(u => userIdsToResolve.Contains(u.Id))
					.Select(u => new { u.Id, u.Username })
					.ToListAsync();
				
				userNames = users.ToDictionary(u => u.Id, u => u.Username ?? $"User_{u.Id}");
			}

			// Atualizar os items com os nomes de usuário encontrados
			foreach (var item in items)
			{
				if (item.UserId.HasValue && string.IsNullOrEmpty(item.Username))
				{
					item.Username = userNames.GetValueOrDefault(item.UserId.Value, $"User_{item.UserId}");
				}
			}

			return Ok(new { total, page = q.Page, pageSize = q.PageSize, items });
		}

		[HttpGet("export")]
		[RequirePermission("audit:export", "audit:read")]
		public async Task<IActionResult> Export([FromQuery] AuditQuery q)
		{
			var rows = await LoadAuditRowsAsync(q);

			var sb = new System.Text.StringBuilder();
			sb.AppendLine(q.IncludeDetails
				? "Id,Data,Usuario,Acao,Tabela,IP,Alteracoes"
				: "Id,Data,Usuario,Acao,Tabela,IP");
			foreach (var a in rows)
			{
				string esc(string? v) => string.IsNullOrEmpty(v) ? "" : "\"" + v.Replace("\"", "\"\"").Replace("\r", " ").Replace("\n", " ") + "\"";
				var cols = new List<string>
				{
					a.Id.ToString(),
					a.CreatedAt.ToString("yyyy-MM-dd HH:mm:ss"),
					esc(a.Username),
					esc(a.Action),
					esc(a.TableName),
					esc(a.IpAddress),
				};
				if (q.IncludeDetails) cols.Add(esc(a.ChangesJson));
				sb.AppendLine(string.Join(',', cols));
			}

			var bytes = System.Text.Encoding.UTF8.GetPreamble().Concat(System.Text.Encoding.UTF8.GetBytes(sb.ToString())).ToArray();
			return File(bytes, "text/csv; charset=utf-8", $"auditoria_{DateTime.UtcNow:yyyyMMddHHmmss}.csv");
		}

		private static List<(string Field, string Before, string After)> ParseChangesForExport(string? changesJson, string action)
		{
			var result = new List<(string Field, string Before, string After)>();
			if (string.IsNullOrWhiteSpace(changesJson)) return result;
			try
			{
				var changes = JsonSerializer.Deserialize<System.Collections.Generic.Dictionary<string, JsonElement>>(changesJson);
				if (changes == null || changes.Count == 0) return result;
				foreach (var kvp in changes)
				{
					var before = "—";
					var after = "—";
					if (kvp.Value.ValueKind == JsonValueKind.Object)
					{
						if (kvp.Value.TryGetProperty("old", out var oldProp) || kvp.Value.TryGetProperty("Old", out oldProp))
							before = oldProp.ToString();
						if (kvp.Value.TryGetProperty("new", out var newProp) || kvp.Value.TryGetProperty("New", out newProp))
							after = newProp.ToString();
					}
					else if (action.Contains("delete", StringComparison.OrdinalIgnoreCase))
						before = kvp.Value.ToString();
					else
						after = kvp.Value.ToString();
					result.Add((kvp.Key, before, after));
				}
			}
			catch
			{
				result.Add(("Alterações", changesJson, "—"));
			}
			return result;
		}

		[HttpGet("export/xlsx")]
		[RequirePermission("audit:export", "audit:read")]
		public async Task<IActionResult> ExportXlsx([FromQuery] AuditQuery q)
		{
			var rows = await LoadAuditRowsAsync(q);
			if (q.IncludeDetails)
			{
				var headers = new[] { "Id", "Data", "Usuário", "Ação", "Tabela", "Campo", "Como estava", "Como ficou", "IP" };
				var dataRows = new List<IReadOnlyList<object?>>();
				foreach (var a in rows)
				{
					var changes = ParseChangesForExport(a.ChangesJson, a.Action ?? "").ToList();
					if (changes.Count == 0)
					{
						dataRows.Add(new object?[]
						{
							a.Id, a.CreatedAt, a.Username ?? "", a.Action, a.TableName, "—", "—", "—", a.IpAddress ?? "",
						});
						continue;
					}
					var first = true;
					foreach (var ch in changes)
					{
						dataRows.Add(new object?[]
						{
							first ? a.Id : (object?)null,
							first ? a.CreatedAt : null,
							first ? a.Username ?? "" : "",
							first ? a.Action : "",
							first ? a.TableName : "",
							ch.Field,
							ch.Before,
							ch.After,
							first ? a.IpAddress ?? "" : "",
						});
						first = false;
					}
				}
				var detailBytes = SpreadsheetExportService.BuildWorkbook("Auditoria", headers, dataRows);
				return File(detailBytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
					$"auditoria_{DateTime.UtcNow:yyyyMMddHHmmss}.xlsx");
			}

			var simpleHeaders = new[] { "Id", "Data", "Usuário", "Ação", "Tabela", "IP" };
			var simpleRows = rows.Select(a => (IReadOnlyList<object?>)new object?[]
			{
				a.Id, a.CreatedAt, a.Username ?? "", a.Action, a.TableName, a.IpAddress ?? "",
			});
			var bytes = SpreadsheetExportService.BuildWorkbook("Auditoria", simpleHeaders, simpleRows);
			return File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
				$"auditoria_{DateTime.UtcNow:yyyyMMddHHmmss}.xlsx");
		}

		[HttpGet("export/pdf")]
		[RequirePermission("audit:export", "audit:read")]
		public async Task<IActionResult> ExportPdf([FromQuery] AuditQuery q)
		{
			var rows = (await LoadAuditRowsAsync(q)).Take(500).ToList();

			QuestPDF.Settings.License = LicenseType.Community;
			var document = Document.Create(container =>
			{
				container.Page(page =>
				{
					page.Size(PageSizes.A4.Landscape());
					page.Margin(1.5f, Unit.Centimetre);
					page.Header().Text("Relatório de auditoria").Bold().FontSize(16);
					page.Content().Table(table =>
					{
						table.ColumnsDefinition(c =>
						{
							c.RelativeColumn(1f); // Data
							c.RelativeColumn(1f); // Usuário
							c.RelativeColumn(1f); // Ação
							c.RelativeColumn(1f); // Tabela
							c.RelativeColumn(1.2f); // Campo
							c.RelativeColumn(2.4f); // Como Estava
							c.RelativeColumn(2.4f); // Como Ficou
						});
						table.Header(h =>
						{
							h.Cell().Text("Data").Bold().FontSize(10);
							h.Cell().Text("Usuário").Bold().FontSize(10);
							h.Cell().Text("Ação").Bold().FontSize(10);
							h.Cell().Text("Tabela").Bold().FontSize(10);
							h.Cell().Text("Campo").Bold().FontSize(10);
							h.Cell().Text("Como estava").Bold().FontSize(10);
							h.Cell().Text("Como ficou").Bold().FontSize(10);
						});
						foreach (var row in rows)
						{
							var dtStr = row.CreatedAt.ToString("dd/MM/yyyy HH:mm");
							var usrStr = row.Username ?? "—";
							var actStr = row.Action ?? "";
							var tblStr = row.TableName ?? "";

							if (!string.IsNullOrWhiteSpace(row.ChangesJson))
							{
								try
								{
									var changes = JsonSerializer.Deserialize<System.Collections.Generic.Dictionary<string, JsonElement>>(row.ChangesJson);
									if (changes != null && changes.Count > 0)
									{
										var first = true;
										foreach (var kvp in changes)
										{
											table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(2).Text(first ? dtStr : "").FontSize(9);
											table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(2).Text(first ? usrStr : "").FontSize(9);
											table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(2).Text(first ? actStr : "").FontSize(9);
											table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(2).Text(first ? tblStr : "").FontSize(9);
											table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(2).Text(kvp.Key).FontSize(9);

											string before = "—";
											string after = "—";

											if (kvp.Value.ValueKind == JsonValueKind.Object)
											{
												if (kvp.Value.TryGetProperty("old", out var oldProp) || kvp.Value.TryGetProperty("Old", out oldProp))
													before = oldProp.ToString();
												if (kvp.Value.TryGetProperty("new", out var newProp) || kvp.Value.TryGetProperty("New", out newProp))
													after = newProp.ToString();
											}
											else
											{
												if (actStr.ToLower().Contains("delete")) before = kvp.Value.ToString();
												else after = kvp.Value.ToString();
											}

											if (before.Length > 200) before = before.Substring(0, 197) + "...";
											if (after.Length > 200) after = after.Substring(0, 197) + "...";

											table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(2).Text(before).FontSize(9);
											table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(2).Text(after).FontSize(9);
											first = false;
										}
										continue;
									}
								}
								catch { }
							}

							table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(2).Text(dtStr).FontSize(9);
							table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(2).Text(usrStr).FontSize(9);
							table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(2).Text(actStr).FontSize(9);
							table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(2).Text(tblStr).FontSize(9);
							table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(2).Text("—").FontSize(9);
							table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(2).Text("—").FontSize(9);
							table.Cell().BorderBottom(0.5f).BorderColor(Colors.Grey.Lighten2).Padding(2).Text("—").FontSize(9);
						}
					});
					page.Footer().AlignCenter().Text($"Gerado em {DateTime.Now:dd/MM/yyyy HH:mm}").FontSize(8);
				});
			});

			using var stream = new System.IO.MemoryStream();
			document.GeneratePdf(stream);
			return File(stream.ToArray(), "application/pdf", $"auditoria_{DateTime.UtcNow:yyyyMMdd}.pdf");
		}
	}
}

