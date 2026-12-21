/** Abre PDF em nova guia para visualização nativa do navegador (sem download automático). */
export function openPdfInNewTab(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  // Sem 'noopener': com ele window.open retorna null e o blob era revogado na hora,
  // quebrando o botão de download/impressão do visualizador do Chrome.
  const opened = window.open(url, '_blank');
  if (!opened) {
    window.alert('Permita pop-ups neste site para visualizar o PDF, ou use outro navegador.');
    URL.revokeObjectURL(url);
    return;
  }
  try { opened.opener = null; } catch { /* ignora */ }
  // Não revogar: o visualizador relê o blob ao baixar/imprimir; é liberado ao fechar/recarregar o sistema.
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
