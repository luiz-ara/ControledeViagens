# Script para corrigir módulos ASP.NET Core no IIS
# Execute como Administrador

Write-Host "=== CORRIGINDO MODULOS ASP.NET CORE NO IIS ===" -ForegroundColor Green

# Verificar se está executando como administrador
$currentUser = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($currentUser)
$isAdmin = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdmin) {
    Write-Host "ERRO: Este script deve ser executado como Administrador!" -ForegroundColor Red
    Write-Host "Clique com o botão direito no PowerShell e selecione 'Executar como administrador'" -ForegroundColor Yellow
    exit 1
}

Write-Host "✓ Executando como Administrador" -ForegroundColor Green

# 1. Verificar recursos do IIS
Write-Host "`n1. Verificando recursos do IIS..." -ForegroundColor Yellow
$iisFeatures = @(
    "IIS-WebServer",
    "IIS-WebServerRole", 
    "IIS-CommonHttpFeatures",
    "IIS-HttpErrors",
    "IIS-HttpLogging",
    "IIS-RequestFiltering",
    "IIS-StaticContent",
    "IIS-DefaultDocument",
    "IIS-DirectoryBrowsing",
    "IIS-ASPNET45",
    "IIS-NetFxExtensibility45",
    "IIS-ISAPIExtensions",
    "IIS-ISAPIFilter"
)

foreach ($feature in $iisFeatures) {
    try {
        $featureStatus = Get-WindowsOptionalFeature -Online -FeatureName $feature -ErrorAction SilentlyContinue
        if ($featureStatus -and $featureStatus.State -eq "Enabled") {
            Write-Host "✓ $feature" -ForegroundColor Green
        } else {
            Write-Host "✗ $feature (não habilitado)" -ForegroundColor Red
            Write-Host "  Habilitando..." -ForegroundColor Yellow
            Enable-WindowsOptionalFeature -Online -FeatureName $feature -All -NoRestart
        }
    } catch {
        Write-Host "⚠ $feature (erro ao verificar)" -ForegroundColor Yellow
    }
}

# 2. Verificar módulos ASP.NET Core instalados
Write-Host "`n2. Verificando módulos ASP.NET Core..." -ForegroundColor Yellow
$aspNetCoreModules = Get-WmiObject -Class Win32_Product | Where-Object {$_.Name -like "*ASP.NET Core Module*"}
if ($aspNetCoreModules) {
    foreach ($module in $aspNetCoreModules) {
        Write-Host "✓ $($module.Name) v$($module.Version)" -ForegroundColor Green
    }
} else {
    Write-Host "✗ Nenhum módulo ASP.NET Core encontrado" -ForegroundColor Red
}

# 3. Registrar módulos no IIS
Write-Host "`n3. Registrando módulos no IIS..." -ForegroundColor Yellow
$appcmdPath = "C:\Windows\System32\inetsrv\appcmd.exe"

# Parar IIS
Write-Host "Parando IIS..." -ForegroundColor Yellow
Stop-Service W3SVC -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 3

# Registrar AspNetCoreModule
Write-Host "Registrando AspNetCoreModule..." -ForegroundColor Yellow
$aspNetCoreModulePath = "${env:ProgramFiles}\IIS\Asp.Net Core Module\aspnetcore.dll"
if (Test-Path $aspNetCoreModulePath) {
    & $appcmdPath install module /name:AspNetCoreModule /image:$aspNetCoreModulePath
    Write-Host "✓ AspNetCoreModule registrado" -ForegroundColor Green
} else {
    Write-Host "✗ AspNetCoreModule não encontrado em $aspNetCoreModulePath" -ForegroundColor Red
}

# Registrar AspNetCoreModuleV2
Write-Host "Registrando AspNetCoreModuleV2..." -ForegroundColor Yellow
$aspNetCoreModuleV2Path = "${env:ProgramFiles}\IIS\Asp.Net Core Module\V2\aspnetcorev2.dll"
if (Test-Path $aspNetCoreModuleV2Path) {
    & $appcmdPath install module /name:AspNetCoreModuleV2 /image:$aspNetCoreModuleV2Path
    Write-Host "✓ AspNetCoreModuleV2 registrado" -ForegroundColor Green
} else {
    Write-Host "✗ AspNetCoreModuleV2 não encontrado em $aspNetCoreModuleV2Path" -ForegroundColor Red
}

# 4. Iniciar IIS
Write-Host "`n4. Iniciando IIS..." -ForegroundColor Yellow
Start-Service W3SVC -ErrorAction SilentlyContinue
Start-Sleep -Seconds 5

# 5. Verificar módulos registrados
Write-Host "`n5. Verificando módulos registrados..." -ForegroundColor Yellow
try {
    $registeredModules = & $appcmdPath list modules
    if ($registeredModules -match "AspNetCoreModule") {
        Write-Host "✓ AspNetCoreModule registrado no IIS" -ForegroundColor Green
    } else {
        Write-Host "✗ AspNetCoreModule não registrado no IIS" -ForegroundColor Red
    }
    
    if ($registeredModules -match "AspNetCoreModuleV2") {
        Write-Host "✓ AspNetCoreModuleV2 registrado no IIS" -ForegroundColor Green
    } else {
        Write-Host "✗ AspNetCoreModuleV2 não registrado no IIS" -ForegroundColor Red
    }
} catch {
    Write-Host "⚠ Erro ao verificar módulos registrados" -ForegroundColor Yellow
}

# 6. Criar web.config de teste
Write-Host "`n6. Criando web.config de teste..." -ForegroundColor Yellow
$publishPath = "C:\inetpub\wwwroot\ControleViagens"
$webConfigPath = Join-Path $publishPath "web.config"

$webConfigContent = @"
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <system.webServer>
    <handlers>
      <add name="aspNetCore" path="*" verb="*" modules="AspNetCoreModuleV2" resourceType="Unspecified" />
    </handlers>
    <aspNetCore processPath="dotnet" arguments=".\ControleViagensAPI.dll" stdoutLogEnabled="true" stdoutLogFile=".\logs\stdout" hostingModel="outofprocess">
      <environmentVariables>
        <environmentVariable name="ASPNETCORE_ENVIRONMENT" value="Production" />
      </environmentVariables>
    </aspNetCore>
  </system.webServer>
</configuration>
"@

if (Test-Path $publishPath) {
    $webConfigContent | Out-File -FilePath $webConfigPath -Encoding UTF8 -Force
    Write-Host "✓ web.config criado em $webConfigPath" -ForegroundColor Green
} else {
    Write-Host "✗ Diretório de publicação não encontrado: $publishPath" -ForegroundColor Red
}

# 7. Criar diretório de logs
Write-Host "`n7. Criando diretório de logs..." -ForegroundColor Yellow
$logsPath = Join-Path $publishPath "logs"
if (Test-Path $publishPath) {
    if (-not (Test-Path $logsPath)) {
        New-Item -ItemType Directory -Path $logsPath -Force | Out-Null
    }
    Write-Host "✓ Diretório de logs criado: $logsPath" -ForegroundColor Green
}

# 8. Configurar permissões
Write-Host "`n8. Configurando permissões..." -ForegroundColor Yellow
if (Test-Path $publishPath) {
    try {
        $acl = Get-Acl $publishPath
        $accessRule = New-Object System.Security.AccessControl.FileSystemAccessRule("IIS_IUSRS", "FullControl", "ContainerInherit,ObjectInherit", "None", "Allow")
        $acl.SetAccessRule($accessRule)
        Set-Acl -Path $publishPath -AclObject $acl
        Write-Host "✓ Permissões configuradas" -ForegroundColor Green
    } catch {
        Write-Host "⚠ Erro ao configurar permissões: $($_.Exception.Message)" -ForegroundColor Yellow
    }
}

# 9. Aguardar inicialização
Write-Host "`n9. Aguardando inicialização..." -ForegroundColor Yellow
Start-Sleep -Seconds 10

# 10. Testar conectividade
Write-Host "`n10. Testando conectividade..." -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "http://localhost:8080" -TimeoutSec 15 -ErrorAction Stop
    Write-Host "✓ Site respondendo: Status $($response.StatusCode)" -ForegroundColor Green
    
    # Testar Swagger
    try {
        $swaggerResponse = Invoke-WebRequest -Uri "http://localhost:8080/swagger" -TimeoutSec 10 -ErrorAction Stop
        Write-Host "✓ Swagger respondendo: Status $($swaggerResponse.StatusCode)" -ForegroundColor Green
    } catch {
        Write-Host "⚠ Swagger ainda não está respondendo" -ForegroundColor Yellow
    }
    
} catch {
    Write-Host "✗ Site não está respondendo: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "Verifique os logs em: $logsPath" -ForegroundColor Yellow
}

Write-Host "`n=== CORREÇÃO CONCLUÍDA ===" -ForegroundColor Green
Write-Host "Site: http://localhost:8080" -ForegroundColor Cyan
Write-Host "Swagger: http://localhost:8080/swagger" -ForegroundColor Cyan
Write-Host "Logs: $logsPath" -ForegroundColor Cyan

Write-Host "`nSe ainda não funcionar, reinstale o ASP.NET Core Hosting Bundle:" -ForegroundColor Yellow
Write-Host "https://dotnet.microsoft.com/download/dotnet/9.0" -ForegroundColor Cyan
