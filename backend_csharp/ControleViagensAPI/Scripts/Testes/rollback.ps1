param(
    [string]$BackupTimestamp
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

. "$PSScriptRoot\deploy.config.ps1"

if (-not $BackupTimestamp) {
    # pega o mais recente
    $latest = Get-ChildItem $BackupRoot | Sort-Object Name -Descending | Select-Object -First 1
    if (-not $latest) { throw "Nenhum backup encontrado em $BackupRoot" }
    $source = $latest.FullName
} else {
    $source = Join-Path $BackupRoot $BackupTimestamp
}

if (-not (Test-Path $source)) { throw "Backup não encontrado: $source" }

Write-Host "Rollback a partir de: $source" -ForegroundColor Cyan
$offline = Join-Path $IisSitePath "app_offline.htm"
Set-Content -Path $offline -Value "<html><body><h2>Em manutenção...</h2></body></html>" -Encoding UTF8
Start-Sleep -Seconds 3

robocopy $source $IisSitePath /MIR | Out-Null

Remove-Item $offline -ErrorAction SilentlyContinue
Write-Host "Execute como Administrador para reciclar IIS: iisreset" -ForegroundColor Yellow
Write-Host "Rollback concluído." -ForegroundColor Green


