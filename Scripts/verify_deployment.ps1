# Guia de Verificação Pós-Deploy
# Execute este script após o deploy para verificar se tudo está funcionando

Write-Host "=========================================" -ForegroundColor Yellow
Write-Host "VERIFICAÇÃO PÓS-DEPLOY" -ForegroundColor Yellow
Write-Host "=========================================" -ForegroundColor Yellow
Write-Host ""

# URLs para testar
$urls = @(
    "http://localhost:5100",
    "http://192.168.1.108:5100"
)

Write-Host "Testando conectividade..." -ForegroundColor Cyan

foreach ($url in $urls) {
    try {
        $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 10
        if ($response.StatusCode -eq 200) {
            Write-Host "  ✓ $url - OK ($($response.StatusCode))" -ForegroundColor Green
        } else {
            Write-Host "  ⚠ $url - Status: $($response.StatusCode)" -ForegroundColor Yellow
        }
    } catch {
        Write-Host "  ✗ $url - Erro: $($_.Exception.Message)" -ForegroundColor Red
    }
}

Write-Host "`nTestando API..." -ForegroundColor Cyan

# Testar endpoint da API
$apiUrls = @(
    "http://localhost:5100/api/auth/test",
    "http://192.168.1.108:5100/api/auth/test"
)

foreach ($apiUrl in $apiUrls) {
    try {
        $response = Invoke-WebRequest -Uri $apiUrl -UseBasicParsing -TimeoutSec 10
        if ($response.StatusCode -eq 200) {
            Write-Host "  ✓ API $apiUrl - OK" -ForegroundColor Green
        } else {
            Write-Host "  ⚠ API $apiUrl - Status: $($response.StatusCode)" -ForegroundColor Yellow
        }
    } catch {
        Write-Host "  ✗ API $apiUrl - Erro: $($_.Exception.Message)" -ForegroundColor Red
    }
}

Write-Host "`nVerificando arquivos..." -ForegroundColor Cyan

# Verificar arquivos essenciais
$files = @(
    "C:\inetpub\wwwroot\ControleViagens - Copia\ControleViagensAPI.dll",
    "C:\inetpub\wwwroot\ControleViagens - Copia\wwwroot\index.html",
    "C:\inetpub\wwwroot\ControleViagens - Copia\appsettings.Production.json"
)

foreach ($file in $files) {
    if (Test-Path $file) {
        $size = (Get-Item $file).Length
        Write-Host "  ✓ $(Split-Path $file -Leaf) ($([math]::Round($size/1KB, 2)) KB)" -ForegroundColor Green
    } else {
        Write-Host "  ✗ $(Split-Path $file -Leaf) - FALTANDO" -ForegroundColor Red
    }
}

Write-Host "`nVerificando processos..." -ForegroundColor Cyan

# Verificar se o processo está rodando
$processes = Get-Process -Name "ControleViagensAPI" -ErrorAction SilentlyContinue
if ($processes) {
    Write-Host "  ✓ Processo ControleViagensAPI rodando (PID: $($processes.Id))" -ForegroundColor Green
} else {
    Write-Host "  ⚠ Processo ControleViagensAPI não encontrado" -ForegroundColor Yellow
}

Write-Host "`n=========================================" -ForegroundColor Green
Write-Host "VERIFICAÇÃO CONCLUÍDA" -ForegroundColor Green
Write-Host "=========================================" -ForegroundColor Green
Write-Host ""
Write-Host "Se todos os testes passaram:" -ForegroundColor Cyan
Write-Host "1. Acesse http://localhost:5100" -ForegroundColor White
Write-Host "2. Faça login com luiz@admin.com" -ForegroundColor White
Write-Host "3. Configure os dados da empresa" -ForegroundColor White
Write-Host "4. Adicione funcionários" -ForegroundColor White
Write-Host "5. Configure veículos" -ForegroundColor White
