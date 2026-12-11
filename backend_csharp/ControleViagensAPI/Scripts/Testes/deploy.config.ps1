# Caminhos e configurações de deploy/backup

# Caminho do projeto (raiz da API)
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$ApiCsproj   = Join-Path $ProjectRoot "ControleViagensAPI.csproj"

# Publicação local antes de enviar ao IIS
$PublishOutput = "C:\publish\ControleViagens"

# Caminho do site no IIS
$IisSiteName  = "ControleViagens"
$IisSitePath  = "C:\inetpub\wwwroot\ControleViagens"

# Diretório de backups no servidor
$BackupRoot   = "C:\backup\ControleViagens"

# Banco de dados (opcional)
$DbBackupEnabled = $false
$MySqlHost  = "localhost"
$MySqlUser  = "root"
$MySqlPass  = "password"
$MySqlDb    = "controle_viagens"

# Verificações rápidas
if (-not (Test-Path $ApiCsproj)) {
    throw "Não encontrei o csproj em: $ApiCsproj"
}

if (-not (Test-Path $PublishOutput)) { New-Item -ItemType Directory -Path $PublishOutput | Out-Null }
if (-not (Test-Path $IisSitePath))   { New-Item -ItemType Directory -Path $IisSitePath   | Out-Null }
if (-not (Test-Path $BackupRoot))    { New-Item -ItemType Directory -Path $BackupRoot    | Out-Null }


