# Solução final para o erro 502.5
Write-Host "=== SOLUÇÃO FINAL PARA ERRO 502.5 ===" -ForegroundColor Green

# 1. Parar todos os processos dotnet
Write-Host "`n1. Parando processos dotnet..." -ForegroundColor Yellow
Get-Process -Name "dotnet" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2
Write-Host "✓ Processos parados" -ForegroundColor Green

# 2. Configurar variáveis de ambiente
Write-Host "`n2. Configurando variáveis de ambiente..." -ForegroundColor Yellow
$env:DOTNET_CLI_TELEMETRY_OPTOUT = "1"
$env:DOTNET_SKIP_FIRST_TIME_EXPERIENCE = "1"
$env:ASPNETCORE_ENVIRONMENT = "Production"
Write-Host "✓ Variáveis configuradas" -ForegroundColor Green

# 3. Navegar para diretório da aplicação
Write-Host "`n3. Navegando para diretório da aplicação..." -ForegroundColor Yellow
$publishPath = "C:\inetpub\wwwroot\ControleViagens"
Set-Location $publishPath
Write-Host "✓ Diretório: $(Get-Location)" -ForegroundColor Green

# 4. Verificar dependências
Write-Host "`n4. Verificando dependências..." -ForegroundColor Yellow
if (Test-Path "ControleViagensAPI.dll") {
    Write-Host "✓ ControleViagensAPI.dll encontrado" -ForegroundColor Green
} else {
    Write-Host "✗ ControleViagensAPI.dll não encontrado" -ForegroundColor Red
    exit 1
}

# 5. Executar aplicação
Write-Host "`n5. Executando aplicação..." -ForegroundColor Yellow
Write-Host "URL: http://localhost:8081" -ForegroundColor Cyan
Write-Host "Pressione Ctrl+C para parar" -ForegroundColor Yellow
Write-Host "`n" + "="*50 -ForegroundColor Green

# Executar aplicação
dotnet ControleViagensAPI.dll --urls="http://localhost:8081"
