$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $projectRoot

$src = Join-Path $projectRoot 'docs\index.html'
if (!(Test-Path $src)) {
    throw "Arquivo HTML de origem nao encontrado: $src"
}

$out = Join-Path $projectRoot 'docs\Documentacao_ControleViagens.docx'

$word = New-Object -ComObject Word.Application
$word.Visible = $false

try {
$doc = $word.Documents.Add()
# Inserir conteúdo do HTML no documento
$rng = $doc.Range()
$rng.InsertFile($src)
# 12 = wdFormatXMLDocument (DOCX)
$doc.SaveAs2($out, 12)
$doc.Close()
}
finally {
    $word.Quit()
}

Write-Output "Gerado: $out"


