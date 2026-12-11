# Script para corrigir permissões do .NET
Write-Host "=== CORRIGINDO PERMISSÕES DO .NET ===" -ForegroundColor Green

# 1. Configurar variáveis de ambiente
Write-Host "`n1. Configurando variáveis de ambiente..." -ForegroundColor Yellow
$env:DOTNET_CLI_TELEMETRY_OPTOUT = "1"
$env:DOTNET_SKIP_FIRST_TIME_EXPERIENCE = "1"
$env:ASPNETCORE_ENVIRONMENT = "Production"
Write-Host "✓ Variáveis configuradas" -ForegroundColor Green

# 2. Testar aplicação
Write-Host "`n2. Testando aplicação..." -ForegroundColor Yellow
$publishPath = "C:\inetpub\wwwroot\ControleViagens"
Set-Location $publishPath

$process = Start-Process -FilePath "dotnet" -ArgumentList "ControleViagensAPI.dll --urls=http://localhost:8081" -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 5

if ($process.HasExited) {
    Write-Host "✗ Aplicação ainda falha" -ForegroundColor Red
} else {
    Write-Host "✓ Aplicação iniciou com sucesso!" -ForegroundColor Green
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
}

Write-Host "`n=== CORREÇÃO CONCLUÍDA ===" -ForegroundColor Green
