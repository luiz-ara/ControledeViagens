Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

. "$PSScriptRoot\deploy.config.ps1"

Write-Host "[1/5] Build Release" -ForegroundColor Cyan
dotnet build $ApiCsproj -c Release | Out-Null

Write-Host "[2/5] Publish" -ForegroundColor Cyan
dotnet publish $ApiCsproj -c Release -o $PublishOutput | Out-Null

Write-Host "[3/5] App Offline" -ForegroundColor Cyan
$offline = Join-Path $IisSitePath "app_offline.htm"
Set-Content -Path $offline -Value "<html><body><h2>Em manutenção...</h2></body></html>" -Encoding UTF8
Start-Sleep -Seconds 3

Write-Host "[4/5] Copiando para IIS" -ForegroundColor Cyan
robocopy $PublishOutput $IisSitePath /MIR | Out-Null

Write-Host "[5/5] Removendo App Offline e reciclando IIS" -ForegroundColor Cyan
Remove-Item $offline -ErrorAction SilentlyContinue
Write-Host "Execute como Administrador para reciclar IIS: iisreset" -ForegroundColor Yellow
Write-Host "Deploy concluído." -ForegroundColor Green


