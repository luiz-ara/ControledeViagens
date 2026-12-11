# Script de backup automático antes de deploy
param(
    [string]$DatabaseName = "controle_viagens",
    [string]$DatabaseUser = "root",
    [string]$DatabasePassword = "",
    [string]$BackupFolder = "C:\Temp\Luiz_Prog\ControleViagens\backups",
    [string]$AppFolder = "C:\inetpub\wwwroot\ControleViagens"
)

Write-Host "=========================================" -ForegroundColor Yellow
Write-Host "BACKUP ANTES DE DEPLOY" -ForegroundColor Yellow
Write-Host "=========================================" -ForegroundColor Yellow
Write-Host ""

# Criar pasta de backup se não existir
if (-not (Test-Path $BackupFolder)) {
    New-Item -ItemType Directory -Path $BackupFolder -Force | Out-Null
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"

try {
    # 1. Backup do Banco de Dados
    Write-Host "Fazendo backup do banco de dados..." -ForegroundColor Cyan
    
    if ([string]::IsNullOrEmpty($DatabasePassword)) {
        $backupFile = "$BackupFolder\database_backup_$timestamp.sql"
        mysqldump -u $DatabaseUser $DatabaseName > $backupFile
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✓ Backup do banco criado: $backupFile" -ForegroundColor Green
        } else {
            Write-Host "✗ Erro no backup do banco" -ForegroundColor Red
        }
    } else {
        # Com senha
        $backupFile = "$BackupFolder\database_backup_$timestamp.sql"
        $env:MYSQL_PWD = $DatabasePassword
        mysqldump -u $DatabaseUser $DatabaseName > $backupFile
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✓ Backup do banco criado: $backupFile" -ForegroundColor Green
        } else {
            Write-Host "✗ Erro no backup do banco" -ForegroundColor Red
        }
    }
    
    # 2. Backup dos Uploads
    Write-Host "Fazendo backup dos uploads..." -ForegroundColor Cyan
    
    if (Test-Path "$AppFolder\wwwroot\uploads") {
        $uploadsBackup = "$BackupFolder\uploads_backup_$timestamp"
        Copy-Item -Path "$AppFolder\wwwroot\uploads" -Destination $uploadsBackup -Recurse -Force
        
        if (Test-Path $uploadsBackup) {
            Write-Host "✓ Backup dos uploads criado: $uploadsBackup" -ForegroundColor Green
        } else {
            Write-Host "✗ Erro no backup dos uploads" -ForegroundColor Red
        }
    } else {
        Write-Host "⚠ Pasta de uploads não encontrada" -ForegroundColor Yellow
    }
    
    # 3. Backup da Configuração
    Write-Host "Fazendo backup da configuração..." -ForegroundColor Cyan
    
    if (Test-Path "$AppFolder\appsettings.Production.json") {
        $configBackup = "$BackupFolder\appsettings_backup_$timestamp.json"
        Copy-Item -Path "$AppFolder\appsettings.Production.json" -Destination $configBackup -Force
        
        if (Test-Path $configBackup) {
            Write-Host "✓ Backup da configuração criado: $configBackup" -ForegroundColor Green
        } else {
            Write-Host "✗ Erro no backup da configuração" -ForegroundColor Red
        }
    } else {
        Write-Host "⚠ Arquivo de configuração não encontrado" -ForegroundColor Yellow
    }
    
    # 4. Listar arquivos de backup
    Write-Host "`nArquivos de backup criados:" -ForegroundColor Cyan
    Get-ChildItem -Path $BackupFolder -Filter "*backup_*" | Sort-Object LastWriteTime -Descending | Select-Object -First 5 | ForEach-Object {
        Write-Host "  - $($_.Name)" -ForegroundColor White
    }
    
    Write-Host "`n=========================================" -ForegroundColor Green
    Write-Host "BACKUP CONCLUÍDO COM SUCESSO!" -ForegroundColor Green
    Write-Host "=========================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "Próximos passos:" -ForegroundColor Cyan
    Write-Host "1. Agora você pode fazer o deploy com segurança" -ForegroundColor White
    Write-Host "2. Se algo der errado, use os arquivos de backup para restaurar" -ForegroundColor White
    Write-Host "3. Mantenha os backups por pelo menos 30 dias" -ForegroundColor White
    
} catch {
    Write-Error "Erro durante o backup: $($_.Exception.Message)"
    exit 1
}