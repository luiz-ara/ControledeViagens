# Script para executar a aplicação diretamente (sem IIS)
# Use este script se o IIS não funcionar

Write-Host "=== EXECUTANDO APLICACAO DIRETAMENTE ===" -ForegroundColor Green

$publishPath = "C:\inetpub\wwwroot\ControleViagens"
$port = 8080

# Verificar se a aplicação existe
if (-not (Test-Path $publishPath)) {
    Write-Host "ERRO: Diretório da aplicação não encontrado: $publishPath" -ForegroundColor Red
    exit 1
}

$exePath = Join-Path $publishPath "ControleViagensAPI.exe"
if (-not (Test-Path $exePath)) {
    Write-Host "ERRO: Executável não encontrado: $exePath" -ForegroundColor Red
    exit 1
}

Write-Host "✓ Aplicação encontrada: $exePath" -ForegroundColor Green

# Verificar se a porta está livre
Write-Host "`n1. Verificando porta $port..." -ForegroundColor Yellow
try {
    $connection = Test-NetConnection -ComputerName localhost -Port $port -WarningAction SilentlyContinue
    if ($connection.TcpTestSucceeded) {
        Write-Host "⚠ Porta $port já está em uso" -ForegroundColor Yellow
        Write-Host "Tentando usar porta 8081..." -ForegroundColor Yellow
        $port = 8081
    } else {
        Write-Host "✓ Porta $port está livre" -ForegroundColor Green
    }
} catch {
    Write-Host "✓ Porta $port está livre" -ForegroundColor Green
}

# Configurar variáveis de ambiente
Write-Host "`n2. Configurando variáveis de ambiente..." -ForegroundColor Yellow
$env:ASPNETCORE_ENVIRONMENT = "Production"
$env:ASPNETCORE_URLS = "http://localhost:$port"

Write-Host "✓ ASPNETCORE_ENVIRONMENT = $env:ASPNETCORE_ENVIRONMENT" -ForegroundColor Green
Write-Host "✓ ASPNETCORE_URLS = $env:ASPNETCORE_URLS" -ForegroundColor Green

# Navegar para o diretório da aplicação
Write-Host "`n3. Navegando para o diretório da aplicação..." -ForegroundColor Yellow
Set-Location $publishPath
Write-Host "✓ Diretório atual: $(Get-Location)" -ForegroundColor Green

# Verificar dependências
Write-Host "`n4. Verificando dependências..." -ForegroundColor Yellow
try {
    $dotnetVersion = dotnet --version
    Write-Host "✓ .NET Version: $dotnetVersion" -ForegroundColor Green
} catch {
    Write-Host "✗ .NET não encontrado" -ForegroundColor Red
    exit 1
}

# Verificar MySQL
Write-Host "`n5. Verificando MySQL..." -ForegroundColor Yellow
try {
    $mysqlVersion = mysql --version
    Write-Host "✓ MySQL encontrado: $mysqlVersion" -ForegroundColor Green
} catch {
    Write-Host "⚠ MySQL não encontrado no PATH" -ForegroundColor Yellow
    Write-Host "A aplicação pode não funcionar sem MySQL" -ForegroundColor Yellow
}

# Executar a aplicação
Write-Host "`n6. Executando a aplicação..." -ForegroundColor Yellow
Write-Host "URL: http://localhost:$port" -ForegroundColor Cyan
Write-Host "Swagger: http://localhost:$port/swagger" -ForegroundColor Cyan
Write-Host "Pressione Ctrl+C para parar a aplicação" -ForegroundColor Yellow
Write-Host "`n" + "="*50 -ForegroundColor Green

try {
    # Executar a aplicação
    & $exePath --urls="http://localhost:$port"
} catch {
    Write-Host "`nERRO ao executar a aplicação: $($_.Exception.Message)" -ForegroundColor Red
    
    # Tentar executar com dotnet
    Write-Host "`nTentando executar com dotnet..." -ForegroundColor Yellow
    try {
        dotnet ControleViagensAPI.dll --urls="http://localhost:$port"
    } catch {
        Write-Host "ERRO ao executar com dotnet: $($_.Exception.Message)" -ForegroundColor Red
        exit 1
    }
}

Write-Host "`n" + "="*50 -ForegroundColor Green
Write-Host "Aplicação finalizada" -ForegroundColor Yellow
