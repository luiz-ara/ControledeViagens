# Scripts de Deploy/Backup/Organização

Pré-requisitos:
- PowerShell (executar como Administrador para operações no IIS)
- .NET SDK/Hosting Bundle instalado
- (Opcional) mysqldump no PATH para backup de banco

## Configuração
Edite `deploy.config.ps1`:
- `$IisSiteName`, `$IisSitePath`, `$PublishOutput`, `$BackupRoot`
- DB: habilite `$DbBackupEnabled` e ajuste host/user/pass/db

## Backup
```powershell
.\backup.ps1           # somente arquivos do site
.\backup.ps1 -IncludeDb # inclui dump do MySQL
```

## Deploy (atualização em produção)
```powershell
.\deploy.ps1
# Ao final, rode como Admin para reciclar:
iisreset
```

## Rollback
```powershell
.\rollback.ps1                # usa o backup mais recente
.\rollback.ps1 -BackupTimestamp 20250101_1200
# Depois, reciclar IIS (Admin): iisreset
```

## Organizar projeto (arquivar artefatos locais)
```powershell
.\organize-project.ps1
```

Saídas:
- Backups em `$BackupRoot\yyyyMMdd_HHmm`
- Arquivo de organização em `../_archive/cleanup_yyyyMMdd_HHmm`


