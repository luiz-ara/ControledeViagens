# Script final para corrigir IIS
Write-Host "=== CORRIGINDO IIS DEFINITIVAMENTE ===" -ForegroundColor Green

# Parar IIS completamente
Write-Host "1. Parando IIS..." -ForegroundColor Yellow
Stop-Service W3SVC -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 3

# Copiar arquivos essenciais
Write-Host "2. Copiando arquivos essenciais..." -ForegroundColor Yellow
$sourcePath = "C:\Temp\ControleViagens\publish-temp"
$targetPath = "C:\inetpub\wwwroot\ControleViagens"

# Copiar apenas arquivos essenciais
$essentialFiles = @(
    "ControleViagensAPI.exe",
    "ControleViagensAPI.pdb", 
    "appsettings.json",
    "appsettings.Production.json",
    "web.config",
    "*.dll"
)

foreach ($pattern in $essentialFiles) {
    $files = Get-ChildItem $sourcePath -Filter $pattern -ErrorAction SilentlyContinue
    foreach ($file in $files) {
        try {
            Copy-Item $file.FullName $targetPath -Force
            Write-Host "✓ $($file.Name)" -ForegroundColor Green
        } catch {
            Write-Host "✗ $($file.Name): $($_.Exception.Message)" -ForegroundColor Red
        }
    }
}

# Criar web.config correto
Write-Host "3. Criando web.config correto..." -ForegroundColor Yellow
$webConfigContent = @"
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <system.webServer>
    <handlers>
      <add name="aspNetCore" path="*" verb="*" modules="AspNetCoreModule" resourceType="Unspecified" />
    </handlers>
    <aspNetCore processPath="dotnet" arguments=".\ControleViagensAPI.dll" stdoutLogEnabled="true" stdoutLogFile=".\logs\stdout" hostingModel="inprocess">
      <environmentVariables>
        <environmentVariable name="ASPNETCORE_ENVIRONMENT" value="Production" />
      </environmentVariables>
    </aspNetCore>
  </system.webServer>
</configuration>
"@

$webConfigPath = Join-Path $targetPath "web.config"
$webConfigContent | Out-File -FilePath $webConfigPath -Encoding UTF8 -Force
Write-Host "✓ web.config criado" -ForegroundColor Green

# Criar diretorio de logs
Write-Host "4. Criando diretorio de logs..." -ForegroundColor Yellow
$logsPath = Join-Path $targetPath "logs"
if (-not (Test-Path $logsPath)) {
    New-Item -ItemType Directory -Path $logsPath -Force | Out-Null
}
Write-Host "✓ Diretorio de logs criado" -ForegroundColor Green

# Configurar permissoes
Write-Host "5. Configurando permissoes..." -ForegroundColor Yellow
try {
    $acl = Get-Acl $targetPath
    $accessRule = New-Object System.Security.AccessControl.FileSystemAccessRule("IIS_IUSRS", "FullControl", "ContainerInherit,ObjectInherit", "None", "Allow")
    $acl.SetAccessRule($accessRule)
    Set-Acl -Path $targetPath -AclObject $acl
    Write-Host "✓ Permissoes configuradas" -ForegroundColor Green
} catch {
    Write-Host "⚠ Erro ao configurar permissoes: $($_.Exception.Message)" -ForegroundColor Yellow
}

# Iniciar IIS
Write-Host "6. Iniciando IIS..." -ForegroundColor Yellow
Start-Service W3SVC -ErrorAction SilentlyContinue
Start-Sleep -Seconds 5

# Aguardar inicializacao
Write-Host "7. Aguardando inicializacao..." -ForegroundColor Yellow
Start-Sleep -Seconds 10

# Testar conectividade
Write-Host "8. Testando conectividade..." -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "http://localhost:8080" -TimeoutSec 15 -ErrorAction Stop
    Write-Host "✓ Site respondendo: Status $($response.StatusCode)" -ForegroundColor Green
    
    # Testar Swagger
    try {
        $swaggerResponse = Invoke-WebRequest -Uri "http://localhost:8080/swagger" -TimeoutSec 10 -ErrorAction Stop
        Write-Host "✓ Swagger respondendo: Status $($swaggerResponse.StatusCode)" -ForegroundColor Green
    } catch {
        Write-Host "⚠ Swagger ainda nao esta respondendo" -ForegroundColor Yellow
    }
    
} catch {
    Write-Host "⚠ Site ainda nao esta respondendo: $($_.Exception.Message)" -ForegroundColor Yellow
    Write-Host "Aguarde alguns segundos e tente novamente." -ForegroundColor Cyan
}

Write-Host "`n=== CORRECAO CONCLUIDA ===" -ForegroundColor Green
Write-Host "Site: http://localhost:8080" -ForegroundColor Cyan
Write-Host "Swagger: http://localhost:8080/swagger" -ForegroundColor Cyan
Write-Host "Logs: $logsPath" -ForegroundColor Cyan
