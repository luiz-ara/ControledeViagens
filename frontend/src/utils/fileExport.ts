/** Abre PDF em nova guia para visualização nativa do navegador (sem download automático). */
export function openPdfInNewTab(blob: Blob, revokeDelayMs = 120_000): void {
  const url = URL.createObjectURL(blob);
  const opened = window.open(url, '_blank', 'noopener,noreferrer');
  if (!opened) {
    window.alert('Permita pop-ups neste site para visualizar o PDF, ou use outro navegador.');
    URL.revokeObjectURL(url);
    return;
  }
  setTimeout(() => URL.revokeObjectURL(url), revokeDelayMs);
}

/** Download direto para planilhas e CSV. */
export function downloadFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function extensionForSpreadsheet(format: 'xlsx' | 'csv'): string {
  return format === 'xlsx' ? 'xlsx' : 'csv';
}
