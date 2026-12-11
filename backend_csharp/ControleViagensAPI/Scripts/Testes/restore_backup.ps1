# Script de restauração de backup
param(
    [string]$BackupFile = "",
    [string]$DatabaseName = "controle_viagens",
    [string]$DatabaseUser = "root",
    [string]$DatabasePassword = "",
    [string]$BackupFolder = "C:\Temp\Luiz_Prog\ControleViagens\backups",
    [string]$AppFolder = "C:\inetpub\wwwroot\ControleViagens"
)

Write-Host "=========================================" -ForegroundColor Yellow
Write-Host "RESTAURAÇÃO DE BACKUP" -ForegroundColor Yellow
Write-Host "=========================================" -ForegroundColor Yellow
Write-Host ""

# Listar backups disponíveis
Write-Host "Backups disponíveis:" -ForegroundColor Cyan
$backups = Get-ChildItem -Path $BackupFolder -Filter "*database_backup_*.sql" | Sort-Object LastWriteTime -Descending
$backups | ForEach-Object -Begin { $i = 1 } -Process {
    Write-Host "$i. $($_.Name) - $(Get-Date $_.LastWriteTime -Format 'dd/MM/yyyy HH:mm')" -ForegroundColor White
    $i++
}

Write-Host ""

if ([string]::IsNullOrEmpty($BackupFile)) {
    $selection = Read-Host "Digite o número do backup para restaurar"
    
    if ($selection -match '^\d+$' -and $selection -ge 1 -and $selection -le $backups.Count) {
        $BackupFile = $backups[$selection - 1].FullName
    } else {
        Write-Host "Seleção inválida!" -ForegroundColor Red
        exit 1
    }
}

Write-Host "ATENÇÃO: Esta operação irá SUBSTITUIR todos os dados atuais!" -ForegroundColor Red
$confirmation = Read-Host "Digite 'SIM' para confirmar"
if ($confirmation -ne "SIM") {
    Write-Host "Restauração cancelada." -ForegroundColor Yellow
    exit 0
}

try {
    # Parar a aplicação
    Write-Host "Parando aplicação..." -ForegroundColor Cyan
    iisreset /stop
    
    # Restaurar banco de dados
    Write-Host "Restaurando banco de dados..." -ForegroundColor Cyan
    
    if ([string]::IsNullOrEmpty($DatabasePassword)) {
        Get-Content $BackupFile | mysql -u $DatabaseUser $DatabaseName
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✓ Banco de dados restaurado" -ForegroundColor Green
        } else {
            Write-Host "✗ Erro ao restaurar banco de dados" -ForegroundColor Red
        }
    } else {
        # Com senha
        $env:MYSQL_PWD = $DatabasePassword
        Get-Content $BackupFile | mysql -u $DatabaseUser $DatabaseName
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✓ Banco de dados restaurado" -ForegroundColor Green
        } else {
            Write-Host "✗ Erro ao restaurar banco de dados" -ForegroundColor Red
        }
    }
    
    # Restaurar uploads (se houver backup)
    Write-Host "Verificando backup de uploads..." -ForegroundColor Cyan
    
    $uploadsBackup = Get-ChildItem -Path $BackupFolder -Filter "uploads_backup_*" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    
    if ($uploadsBackup) {
        $confirmation = Read-Host "Encontrado backup de uploads. Restaurar? (S/N)"
        if ($confirmation -eq "S" -or $confirmation -eq "s") {
            if (Test-Path "$AppFolder\wwwroot\uploads") {
                Remove-Item -Path "$AppFolder\wwwroot\uploads" -Recurse -Force
            }
            
            Copy-Item -Path $uploadsBackup.FullName -Destination "$AppFolder\wwwroot\uploads" -Recurse -Force
            
            if (Test-Path "$AppFolder\wwwroot\uploads") {
                Write-Host "✓ Uploads restaurados" -ForegroundColor Green
            } else {
                Write-Host "✗ Erro ao restaurar uploads" -ForegroundColor Red
            }
        }
    }
    
    # Reiniciar aplicação
    Write-Host "Reiniciando aplicação..." -ForegroundColor Cyan
    iisreset /start
    
    Write-Host "`n=========================================" -ForegroundColor Green
    Write-Host "RESTAURAÇÃO CONCLUÍDA!" -ForegroundColor Green
    Write-Host "=========================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "Aplicação restaurada e reiniciada." -ForegroundColor Cyan
    
} catch {
    Write-Error "Erro durante a restauração: $($_.Exception.Message)"
    exit 1
}
