# Script de deploy personalizável para produção
param(
    [string]$IISPath = "C:\inetpub\wwwroot\ControleViagens",
    [string]$CustomPath = "",
    [switch]$Force = $false
)

# Se CustomPath foi especificado, usar ele
if ($CustomPath -ne "") {
    $IISPath = $CustomPath
}

Write-Host "=========================================" -ForegroundColor Yellow
Write-Host "DEPLOY PARA PRODUÇÃO" -ForegroundColor Yellow
Write-Host "=========================================" -ForegroundColor Yellow
Write-Host "Pasta de destino: $IISPath" -ForegroundColor Cyan
Write-Host ""

if (-not $Force) {
    Write-Host "ATENÇÃO: Este script irá fazer deploy para:" -ForegroundColor Red
    Write-Host "  $IISPath" -ForegroundColor Red
    Write-Host ""
    $confirmation = Read-Host "Digite 'SIM' para confirmar"
    if ($confirmation -ne "SIM") {
        Write-Host "Deploy cancelado." -ForegroundColor Yellow
        exit 0
    }
}

# Criar pasta se não existir
if (-not (Test-Path $IISPath)) {
    Write-Host "Criando pasta: $IISPath" -ForegroundColor Yellow
    New-Item -ItemType Directory -Path $IISPath -Force | Out-Null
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
    Write-Host "Arquivos salvos em: $IISPath" -ForegroundColor Cyan
    Write-Host "Acesse: http://localhost:5100" -ForegroundColor Cyan
    
    # Mostrar tamanho da pasta
    $size = (Get-ChildItem $IISPath -Recurse | Measure-Object -Property Length -Sum).Sum
    $sizeMB = [math]::Round($size / 1MB, 2)
    Write-Host "Tamanho total: $sizeMB MB" -ForegroundColor Cyan
    
} catch {
    Write-Error "Erro: $($_.Exception.Message)"
    exit 1
} finally {
    Set-Location "C:\Temp\Luiz_Prog\ControleViagens - Copia"
}
