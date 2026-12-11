# Script simples de deploy para produção
param(
    [string]$IISPath = "C:\inetpub\wwwroot\ControleViagens",
    [switch]$Force = $false
)

Write-Host "=========================================" -ForegroundColor Yellow
Write-Host "DEPLOY SIMPLES PARA PRODUÇÃO" -ForegroundColor Yellow
Write-Host "=========================================" -ForegroundColor Yellow
Write-Host ""

if (-not $Force) {
    Write-Host "ATENÇÃO: Este script irá fazer deploy para produção!" -ForegroundColor Red
    $confirmation = Read-Host "Digite 'SIM' para confirmar"
    if ($confirmation -ne "SIM") {
        Write-Host "Deploy cancelado." -ForegroundColor Yellow
        exit 0
    }
}

try {
    # Passo 1: Build do Frontend
    Write-Host "Build do frontend..." -ForegroundColor Cyan
    Set-Location "C:\Temp\Luiz_Prog\ControleViagens - Copia\frontend"
    npm run build:deploy
    
    if ($LASTEXITCODE -ne 0) {
        throw "Erro no build do frontend"
    }
    Write-Host "Frontend OK!" -ForegroundColor Green
    
    # Passo 2: Publicação do Backend
    Write-Host "Publicação do backend..." -ForegroundColor Cyan
    Set-Location "C:\Temp\Luiz_Prog\ControleViagens - Copia\backend_csharp\ControleViagensAPI"
    dotnet publish --configuration Release --output $IISPath --self-contained false --runtime win-x64
    
    if ($LASTEXITCODE -ne 0) {
        throw "Erro na publicação do backend"
    }
    Write-Host "Backend OK!" -ForegroundColor Green
    
    # Passo 3: Verificação
    Write-Host "Verificando arquivos..." -ForegroundColor Cyan
    if (Test-Path "$IISPath\ControleViagensAPI.dll") {
        Write-Host "✓ Backend publicado" -ForegroundColor Green
    } else {
        Write-Host "✗ Backend não encontrado" -ForegroundColor Red
    }
    
    if (Test-Path "$IISPath\wwwroot\index.html") {
        Write-Host "✓ Frontend copiado" -ForegroundColor Green
    } else {
        Write-Host "✗ Frontend não encontrado" -ForegroundColor Red
    }
    
    Write-Host "`n=========================================" -ForegroundColor Green
    Write-Host "DEPLOY CONCLUÍDO!" -ForegroundColor Green
    Write-Host "=========================================" -ForegroundColor Green
    Write-Host "Acesse: http://localhost:5100" -ForegroundColor Cyan
    
} catch {
    Write-Error "Erro: $($_.Exception.Message)"
    exit 1
} finally {
    Set-Location "C:\Temp\Luiz_Prog\ControleViagens - Copia"
}
