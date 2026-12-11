# Script para testar diferentes configuracoes de web.config
param(
    [string]$PublishPath = "C:\inetpub\wwwroot\ControleViagens"
)

Write-Host "=== TESTANDO DIFERENTES CONFIGURACOES DE WEB.CONFIG ===" -ForegroundColor Green

# Criar diretorio de logs se nao existir
$logsPath = Join-Path $PublishPath "logs"
if (-not (Test-Path $logsPath)) {
    New-Item -ItemType Directory -Path $logsPath -Force | Out-Null
    Write-Host "Diretorio de logs criado: $logsPath" -ForegroundColor Yellow
}

# Configuracao 1: AspNetCoreModuleV2 com outofprocess
Write-Host "`n1. Testando AspNetCoreModuleV2 (outofprocess)..." -ForegroundColor Yellow
$config1 = @"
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

$webConfigPath = Join-Path $PublishPath "web.config"
$config1 | Out-File -FilePath $webConfigPath -Encoding UTF8 -Force
Write-Host "Configuracao 1 aplicada. Teste: http://localhost:8080" -ForegroundColor Cyan
Write-Host "Pressione Enter para continuar..." -ForegroundColor Yellow
Read-Host

# Configuracao 2: AspNetCoreModuleV2 com inprocess
Write-Host "`n2. Testando AspNetCoreModuleV2 (inprocess)..." -ForegroundColor Yellow
$config2 = @"
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <system.webServer>
    <handlers>
      <add name="aspNetCore" path="*" verb="*" modules="AspNetCoreModuleV2" resourceType="Unspecified" />
    </handlers>
    <aspNetCore processPath="dotnet" arguments=".\ControleViagensAPI.dll" stdoutLogEnabled="true" stdoutLogFile=".\logs\stdout" hostingModel="inprocess">
      <environmentVariables>
        <environmentVariable name="ASPNETCORE_ENVIRONMENT" value="Production" />
      </environmentVariables>
    </aspNetCore>
  </system.webServer>
</configuration>
"@

$config2 | Out-File -FilePath $webConfigPath -Encoding UTF8 -Force
Write-Host "Configuracao 2 aplicada. Teste: http://localhost:8080" -ForegroundColor Cyan
Write-Host "Pressione Enter para continuar..." -ForegroundColor Yellow
Read-Host

# Configuracao 3: AspNetCoreModule com inprocess
Write-Host "`n3. Testando AspNetCoreModule (inprocess)..." -ForegroundColor Yellow
$config3 = @"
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

$config3 | Out-File -FilePath $webConfigPath -Encoding UTF8 -Force
Write-Host "Configuracao 3 aplicada. Teste: http://localhost:8080" -ForegroundColor Cyan
Write-Host "Pressione Enter para continuar..." -ForegroundColor Yellow
Read-Host

# Configuracao 4: AspNetCoreModule com outofprocess
Write-Host "`n4. Testando AspNetCoreModule (outofprocess)..." -ForegroundColor Yellow
$config4 = @"
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <system.webServer>
    <handlers>
      <add name="aspNetCore" path="*" verb="*" modules="AspNetCoreModule" resourceType="Unspecified" />
    </handlers>
    <aspNetCore processPath="dotnet" arguments=".\ControleViagensAPI.dll" stdoutLogEnabled="true" stdoutLogFile=".\logs\stdout" hostingModel="outofprocess">
      <environmentVariables>
        <environmentVariable name="ASPNETCORE_ENVIRONMENT" value="Production" />
      </environmentVariables>
    </aspNetCore>
  </system.webServer>
</configuration>
"@

$config4 | Out-File -FilePath $webConfigPath -Encoding UTF8 -Force
Write-Host "Configuracao 4 aplicada. Teste: http://localhost:8080" -ForegroundColor Cyan

Write-Host "`n=== TESTE CONCLUIDO ===" -ForegroundColor Green
Write-Host "Verifique qual configuracao funcionou e mantenha essa." -ForegroundColor Yellow
