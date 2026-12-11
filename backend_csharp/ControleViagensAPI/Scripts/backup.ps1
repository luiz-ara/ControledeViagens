param(
    [switch]$IncludeDb
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

. "$PSScriptRoot\deploy.config.ps1"

$timestamp = Get-Date -Format yyyyMMdd_HHmm
$backupDir = Join-Path $BackupRoot $timestamp
New-Item -ItemType Directory -Path $backupDir | Out-Null

Write-Host "[1/2] Backupeando site IIS para: $backupDir" -ForegroundColor Cyan
robocopy $IisSitePath $backupDir /MIR | Out-Null

if ($IncludeDb -and $DbBackupEnabled) {
    Write-Host "[2/2] Backupeando MySQL ($MySqlDb)" -ForegroundColor Cyan
    $dumpPath = Join-Path $backupDir ("${MySqlDb}_$timestamp.sql")
    $env:MYSQL_PWD = $MySqlPass
    & mysqldump -h $MySqlHost -u $MySqlUser $MySqlDb > $dumpPath
    if ($LASTEXITCODE -ne 0) { throw "Falha no mysqldump. Verifique credenciais e PATH." }
}

Write-Host "Backup concluído em: $backupDir" -ForegroundColor Green


