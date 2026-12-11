# Script para configurar aplicação dentro do Default Web Site
param(
    [string]$VirtualDirectoryName = "ControleViagens",
    [string]$PhysicalPath = "C:\inetpub\wwwroot\ControleViagens",
    [string]$AppPoolName = "ControleViagensAppPool",
    [switch]$Force = $false
)

Write-Host "=========================================" -ForegroundColor Yellow
Write-Host "CONFIGURAR APLICAÇÃO NO DEFAULT WEB SITE" -ForegroundColor Yellow
Write-Host "=========================================" -ForegroundColor Yellow
Write-Host ""

if (-not $Force) {
    Write-Host "Este script irá:" -ForegroundColor Cyan
    Write-Host "  1. Criar Application Pool dedicado" -ForegroundColor White
    Write-Host "  2. Adicionar Virtual Directory no Default Web Site" -ForegroundColor White
    Write-Host "  3. Configurar permissões" -ForegroundColor White
    Write-Host ""
    Write-Host "A URL será: http://srv-web/$VirtualDirectoryName" -ForegroundColor Cyan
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
    
    Write-Host "   ✓ Application Pool criado" -ForegroundColor Green
    
    # 2. Verificar se Default Web Site existe
    Write-Host "`n2. Verificando Default Web Site..." -ForegroundColor Cyan
    
    if (-not (Test-Path "IIS:\Sites\Default Web Site")) {
        Write-Host "   ✗ Default Web Site não encontrado!" -ForegroundColor Red
        Write-Host "   Criando Default Web Site..." -ForegroundColor Yellow
        
        New-Website -Name "Default Web Site" -Port 80 -PhysicalPath "C:\inetpub\wwwroot" -ApplicationPool "DefaultAppPool"
    }
    
    Write-Host "   ✓ Default Web Site verificado" -ForegroundColor Green
    
    # 3. Remover Virtual Directory existente se houver
    Write-Host "`n3. Configurando Virtual Directory..." -ForegroundColor Cyan
    
    $defaultSite = Get-Website -Name "Default Web Site"
    
    if (Get-WebVirtualDirectory -Site "Default Web Site" -Name $VirtualDirectoryName -ErrorAction SilentlyContinue) {
        Write-Host "   Removendo Virtual Directory existente..." -ForegroundColor Yellow
        Remove-WebVirtualDirectory -Site "Default Web Site" -Name $VirtualDirectoryName
        Start-Sleep -Seconds 1
    }
    
    # 4. Criar Virtual Directory e converter para Application
    New-WebVirtualDirectory -Site "Default Web Site" -Name $VirtualDirectoryName -PhysicalPath $PhysicalPath
    
    # Converter Virtual Directory em Application
    ConvertTo-WebApplication -PSPath "IIS:\Sites\Default Web Site\$VirtualDirectoryName"
    
    # Atribuir Application Pool
    Set-ItemProperty -Path "IIS:\Sites\Default Web Site\$VirtualDirectoryName" -Name applicationPool -Value $AppPoolName
    
    Write-Host "   ✓ Virtual Directory criado como Application" -ForegroundColor Green
    
    # 5. Configurar web.config
    Write-Host "`n4. Configurando web.config..." -ForegroundColor Cyan
    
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
        <environmentVariable name="ASPNETCORE_URLS" value="http://localhost:80" />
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
    
    # 6. Configurar Permissões
    Write-Host "`n5. Configurando permissões..." -ForegroundColor Cyan
    
    if (Test-Path $PhysicalPath) {
        icacls $PhysicalPath /grant "IIS_IUSRS:(OI)(CI)F" /T /C | Out-Null
        icacls $PhysicalPath /grant "IIS AppPool\$AppPoolName:(OI)(CI)F" /T /C | Out-Null
        Write-Host "   ✓ Permissões configuradas" -ForegroundColor Green
    } else {
        Write-Host "   ⚠ Pasta não encontrada: $PhysicalPath" -ForegroundColor Yellow
    }
    
    # 7. Criar pasta de logs
    Write-Host "`n6. Criando pasta de logs..." -ForegroundColor Cyan
    
    $logsPath = "$PhysicalPath\logs"
    if (-not (Test-Path $logsPath)) {
        New-Item -ItemType Directory -Path $logsPath -Force | Out-Null
        icacls $logsPath /grant "IIS_IUSRS:(OI)(CI)F" | Out-Null
        Write-Host "   ✓ Pasta de logs criada" -ForegroundColor Green
    } else {
        Write-Host "   ✓ Pasta de logs já existe" -ForegroundColor Green
    }
    
    # 8. Iniciar Application Pool e Site
    Write-Host "`n7. Iniciando serviços..." -ForegroundColor Cyan
    
    Start-WebAppPool -Name $AppPoolName
    Start-Sleep -Seconds 2
    iisreset
    
    Write-Host "`n=========================================" -ForegroundColor Green
    Write-Host "CONFIGURAÇÃO CONCLUÍDA!" -ForegroundColor Green
    Write-Host "=========================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "Aplicação criada como Virtual Directory no Default Web Site!" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "URLs de acesso:" -ForegroundColor Yellow
    Write-Host "  - http://srv-web/$VirtualDirectoryName" -ForegroundColor White
    Write-Host "  - http://192.168.1.46/$VirtualDirectoryName" -ForegroundColor White
    Write-Host ""
    Write-Host "Você precisará atualizar o frontend para usar:" -ForegroundColor Cyan
    Write-Host "  baseURL: 'http://srv-web/$VirtualDirectoryName/api'" -ForegroundColor White
    
} catch {
    Write-Error "Erro durante a configuração: $($_.Exception.Message)"
    exit 1
}
