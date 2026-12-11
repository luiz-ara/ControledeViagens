# Script para corrigir web.config
param(
    [string]$PublishPath = "C:\inetpub\wwwroot\ControleViagens"
)

Write-Host "=== Corrigindo web.config ===" -ForegroundColor Green

try {
    # Backup do web.config atual
    $webConfigPath = Join-Path $PublishPath "web.config"
    $backupPath = Join-Path $PublishPath "web.config.backup"
    
    if (Test-Path $webConfigPath) {
        Copy-Item $webConfigPath $backupPath -Force
        Write-Host "Backup criado: $backupPath" -ForegroundColor Yellow
    }
    
    # Criar diretorio de logs
    $logsPath = Join-Path $PublishPath "logs"
    if (-not (Test-Path $logsPath)) {
        New-Item -ItemType Directory -Path $logsPath -Force | Out-Null
        Write-Host "Diretorio de logs criado: $logsPath" -ForegroundColor Yellow
    }
    
    # Copiar web.config simplificado
    $simpleConfigPath = ".\web.config.simple"
    if (Test-Path $simpleConfigPath) {
        Copy-Item $simpleConfigPath $webConfigPath -Force
        Write-Host "web.config simplificado copiado" -ForegroundColor Green
    } else {
        Write-Host "Arquivo web.config.simple nao encontrado" -ForegroundColor Red
        exit 1
    }
    
    # Verificar se foi copiado corretamente
    if (Test-Path $webConfigPath) {
        Write-Host "✓ web.config atualizado com sucesso" -ForegroundColor Green
        
        # Mostrar conteudo
        Write-Host "Conteudo do web.config:" -ForegroundColor Cyan
        Get-Content $webConfigPath | ForEach-Object { Write-Host "  $_" -ForegroundColor Gray }
    } else {
        Write-Host "✗ Erro ao copiar web.config" -ForegroundColor Red
    }
    
} catch {
    Write-Host "Erro: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host "=== Correcao concluida ===" -ForegroundColor Green
Write-Host "Teste o site em: http://localhost:8080" -ForegroundColor Cyan
