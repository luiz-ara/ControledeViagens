# Script para configurar IIS corretamente para .NET Core
param(
    [string]$SiteName = "ControleViagens",
    [string]$AppPoolName = "ControleViagensAppPool",
    [string]$PhysicalPath = "C:\inetpub\wwwroot\ControleViagens",
    [int]$Port = 8080,
    [switch]$Force = $false
)

Write-Host "=========================================" -ForegroundColor Yellow
Write-Host "CONFIGURAÇÃO DE IIS PARA .NET CORE" -ForegroundColor Yellow
Write-Host "=========================================" -ForegroundColor Yellow
Write-Host ""

if (-not $Force) {
    Write-Host "Este script irá:" -ForegroundColor Cyan
    Write-Host "  1. Criar Application Pool dedicado" -ForegroundColor White
    Write-Host "  2. Criar Site dedicado no IIS" -ForegroundColor White
    Write-Host "  3. Configurar web.config" -ForegroundColor White
    Write-Host "  4. Configurar permissões" -ForegroundColor White
    Write-Host ""
    $confirmation = Read-Host "Digite 'SIM' para continuar"
    if ($confirmation -ne "SIM") {
        Write-Host "Operação cancelada." -ForegroundColor Yellow
        exit 0
    }
}

Import-Module WebAdministration

try {
    # 1. Criar Application Pool
    Write-Host "`n1. Criando Application Pool..." -ForegroundColor Cyan
    
    if (Test-Path "IIS:\AppPools\$AppPoolName") {
        Write-Host "   Removendo Application Pool existente..." -ForegroundColor Yellow
        Remove-WebAppPool -Name $AppPoolName
        Start-Sleep -Seconds 2
    }
    
    New-WebAppPool -Name $AppPoolName
    Set-ItemProperty -Path "IIS:\AppPools\$AppPoolName" -Name processModel.identityType -Value ApplicationPoolIdentity
    Set-ItemProperty -Path "IIS:\AppPools\$AppPoolName" -Name managedRuntimeVersion -Value ""
    Set-ItemProperty -Path "IIS:\AppPools\$AppPoolName" -Name enable32BitAppOnWin64 -Value $false
    Set-ItemProperty -Path "IIS:\AppPools\$AppPoolName" -Name startMode -Value "AlwaysRunning"
    Set-ItemProperty -Path "IIS:\AppPools\$AppPoolName" -Name idleTimeoutAction -Value "Terminate"
    
    Write-Host "   ✓ Application Pool criado" -ForegroundColor Green
    
    # 2. Criar Site
    Write-Host "`n2. Criando Site..." -ForegroundColor Cyan
    
    if (Test-Path "IIS:\Sites\$SiteName") {
        Write-Host "   Removendo site existente..." -ForegroundColor Yellow
        Remove-Website -Name $SiteName
        Start-Sleep -Seconds 2
    }
    
    New-Website -Name $SiteName -Port $Port -PhysicalPath $PhysicalPath -ApplicationPool $AppPoolName
    
    Write-Host "   ✓ Site criado" -ForegroundColor Green
    
    # 3. Configurar web.config
    Write-Host "`n3. Configurando web.config..." -ForegroundColor Cyan
    
    $webConfigPath = "$PhysicalPath\web.config"
    
    $webConfigContent = @"
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <system.webServer>
    <handlers>
      <add name="aspNetCore" path="*" verb="*" modules="AspNetCoreModuleV2" resourceType="Unspecified" />
    </handlers>
    <aspNetCore processPath=".\ControleViagensAPI.exe" arguments="" stdoutLogEnabled="true" stdoutLogFile=".\logs\stdout" hostingModel="outofprocess" startupTimeLimit="3600" shutdownTimeLimit="600">
      <environmentVariables>
        <environmentVariable name="ASPNETCORE_ENVIRONMENT" value="Production" />
        <environmentVariable name="ASPNETCORE_URLS" value="http://localhost:$Port" />
      </environmentVariables>
    </aspNetCore>
    <defaultDocument>
      <files>
        <add value="index.html" />
      </files>
    </defaultDocument>
    <staticContent>
      <mimeMap fileExtension=".json" mimeType="application/json" />
      <mimeMap fileExtension=".woff" mimeType="application/font-woff" />
      <mimeMap fileExtension=".woff2" mimeType="application/font-woff2" />
    </staticContent>
  </system.webServer>
</configuration>
"@
    
    if (-not (Test-Path $webConfigPath)) {
        $webConfigContent | Out-File -FilePath $webConfigPath -Encoding UTF8 -Force
        Write-Host "   ✓ web.config criado" -ForegroundColor Green
    } else {
        Write-Host "   ⚠ web.config já existe" -ForegroundColor Yellow
    }
    
    # 4. Configurar Permissões
    Write-Host "`n4. Configurando permissões..." -ForegroundColor Cyan
    
    if (Test-Path $PhysicalPath) {
        icacls $PhysicalPath /grant "IIS_IUSRS:(OI)(CI)F" /T /C | Out-Null
        icacls $PhysicalPath /grant "IIS AppPool\$AppPoolName:(OI)(CI)F" /T /C | Out-Null
        Write-Host "   ✓ Permissões configuradas" -ForegroundColor Green
    } else {
        Write-Host "   ⚠ Pasta não encontrada: $PhysicalPath" -ForegroundColor Yellow
    }
    
    # 5. Criar pasta de logs
    Write-Host "`n5. Criando pasta de logs..." -ForegroundColor Cyan
    
    $logsPath = "$PhysicalPath\logs"
    if (-not (Test-Path $logsPath)) {
        New-Item -ItemType Directory -Path $logsPath -Force | Out-Null
        icacls $logsPath /grant "IIS_IUSRS:(OI)(CI)F" | Out-Null
        Write-Host "   ✓ Pasta de logs criada" -ForegroundColor Green
    } else {
        Write-Host "   ✓ Pasta de logs já existe" -ForegroundColor Green
    }
    
    # 6. Iniciar Application Pool
    Write-Host "`n6. Iniciando Application Pool..." -ForegroundColor Cyan
    Start-WebAppPool -Name $AppPoolName
    Start-Sleep -Seconds 2
    
    $appPoolState = Get-WebAppPoolState -Name $AppPoolName
    if ($appPoolState.Value -eq "Started") {
        Write-Host "   ✓ Application Pool iniciado" -ForegroundColor Green
    } else {
        Write-Host "   ⚠ Application Pool não iniciado: $($appPoolState.Value)" -ForegroundColor Yellow
    }
    
    # 7. Iniciar Site
    Write-Host "`n7. Iniciando Site..." -ForegroundColor Cyan
    Start-Website -Name $SiteName
    
    Write-Host "`n=========================================" -ForegroundColor Green
    Write-Host "CONFIGURAÇÃO CONCLUÍDA!" -ForegroundColor Green
    Write-Host "=========================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "Site criado: $SiteName" -ForegroundColor Cyan
    Write-Host "Porta: $Port" -ForegroundColor Cyan
    Write-Host "Application Pool: $AppPoolName" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Acesse: http://srv-web:$Port" -ForegroundColor Yellow
    Write-Host "ou: http://localhost:$Port" -ForegroundColor Yellow
    
} catch {
    Write-Error "Erro durante a configuração: $($_.Exception.Message)"
    exit 1
}
