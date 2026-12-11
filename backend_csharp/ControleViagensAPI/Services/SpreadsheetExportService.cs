using ClosedXML.Excel;

namespace ControleViagensAPI.Services;

public static class SpreadsheetExportService
{
    public static byte[] BuildWorkbook(string sheetName, IReadOnlyList<string> headers, IEnumerable<IReadOnlyList<object?>> rows)
    {
        using var workbook = new XLWorkbook();
        var sheet = workbook.Worksheets.Add(string.IsNullOrWhiteSpace(sheetName) ? "Dados" : sheetName.Truncate(31));

        for (var c = 0; c < headers.Count; c++)
        {
            sheet.Cell(1, c + 1).Value = headers[c];
            sheet.Cell(1, c + 1).Style.Font.Bold = true;
        }

        var rowIndex = 2;
        foreach (var row in rows)
        {
            for (var c = 0; c < row.Count; c++)
            {
                var cell = sheet.Cell(rowIndex, c + 1);
                var value = row[c];
                if (value is null)
                    cell.Clear();
                else if (value is DateTime dt)
                    cell.Value = dt;
                else if (value is decimal or double or float or int or long)
                    cell.Value = Convert.ToDouble(value);
                else
                    cell.Value = value.ToString();
            }
            rowIndex++;
        }

        sheet.Columns().AdjustToContents();
        using var stream = new MemoryStream();
        workbook.SaveAs(stream);
        return stream.ToArray();
    }
}

internal static class StringTruncateExtensions
{
    public static string Truncate(this string value, int maxLength) =>
        value.Length <= maxLength ? value : value[..maxLength];
}
