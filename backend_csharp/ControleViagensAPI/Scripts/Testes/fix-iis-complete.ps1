# Script completo para corrigir IIS
param(
    [string]$SiteName = "ControleViagens",
    [string]$PublishPath = "C:\inetpub\wwwroot\ControleViagens"
)

Write-Host "=== CORRIGINDO IIS COMPLETAMENTE ===" -ForegroundColor Green

try {
    # 1. Parar site
    Write-Host "1. Parando site..." -ForegroundColor Yellow
    try {
        Stop-Website -Name $SiteName -ErrorAction SilentlyContinue
        Write-Host "✓ Site parado" -ForegroundColor Green
    } catch {
        Write-Host "⚠ Site ja estava parado" -ForegroundColor Yellow
    }
    
    # 2. Aguardar
    Start-Sleep -Seconds 3
    
    # 3. Backup web.config atual
    Write-Host "2. Fazendo backup do web.config..." -ForegroundColor Yellow
    $webConfigPath = Join-Path $PublishPath "web.config"
    $backupPath = Join-Path $PublishPath "web.config.backup.$(Get-Date -Format 'yyyyMMdd-HHmmss')"
    
    if (Test-Path $webConfigPath) {
        Copy-Item $webConfigPath $backupPath -Force
        Write-Host "✓ Backup criado: $backupPath" -ForegroundColor Green
    }
    
    # 4. Criar diretorio de logs
    Write-Host "3. Criando diretorio de logs..." -ForegroundColor Yellow
    $logsPath = Join-Path $PublishPath "logs"
    if (-not (Test-Path $logsPath)) {
        New-Item -ItemType Directory -Path $logsPath -Force | Out-Null
        Write-Host "✓ Diretorio de logs criado" -ForegroundColor Green
    } else {
        Write-Host "✓ Diretorio de logs ja existe" -ForegroundColor Green
    }
    
    # 5. Criar web.config correto
    Write-Host "4. Criando web.config correto..." -ForegroundColor Yellow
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
    
    $webConfigContent | Out-File -FilePath $webConfigPath -Encoding UTF8 -Force
    Write-Host "✓ web.config criado" -ForegroundColor Green
    
    # 6. Configurar permissoes
    Write-Host "5. Configurando permissoes..." -ForegroundColor Yellow
    try {
        $acl = Get-Acl $PublishPath
        $accessRule = New-Object System.Security.AccessControl.FileSystemAccessRule("IIS_IUSRS", "FullControl", "ContainerInherit,ObjectInherit", "None", "Allow")
        $acl.SetAccessRule($accessRule)
        Set-Acl -Path $PublishPath -AclObject $acl
        Write-Host "✓ Permissoes configuradas" -ForegroundColor Green
    } catch {
        Write-Host "⚠ Erro ao configurar permissoes: $($_.Exception.Message)" -ForegroundColor Yellow
    }
    
    # 7. Configurar Application Pool
    Write-Host "6. Configurando Application Pool..." -ForegroundColor Yellow
    try {
        Set-ItemProperty -Path "IIS:\AppPools\DefaultAppPool" -Name processModel.identityType -Value ApplicationPoolIdentity -ErrorAction SilentlyContinue
        Set-ItemProperty -Path "IIS:\AppPools\DefaultAppPool" -Name managedRuntimeVersion -Value "" -ErrorAction SilentlyContinue
        Set-ItemProperty -Path "IIS:\AppPools\DefaultAppPool" -Name enable32BitAppOnWin64 -Value $false -ErrorAction SilentlyContinue
        Write-Host "✓ Application Pool configurado" -ForegroundColor Green
    } catch {
        Write-Host "⚠ Erro ao configurar Application Pool: $($_.Exception.Message)" -ForegroundColor Yellow
    }
    
    # 8. Aguardar
    Start-Sleep -Seconds 2
    
    # 9. Iniciar site
    Write-Host "7. Iniciando site..." -ForegroundColor Yellow
    try {
        Start-Website -Name $SiteName
        Write-Host "✓ Site iniciado" -ForegroundColor Green
    } catch {
        Write-Host "⚠ Erro ao iniciar site: $($_.Exception.Message)" -ForegroundColor Yellow
    }
    
    # 10. Aguardar inicializacao
    Write-Host "8. Aguardando inicializacao..." -ForegroundColor Yellow
    Start-Sleep -Seconds 5
    
    # 11. Testar conectividade
    Write-Host "9. Testando conectividade..." -ForegroundColor Yellow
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
    
    # 12. Verificar logs
    Write-Host "10. Verificando logs..." -ForegroundColor Yellow
    $logFiles = Get-ChildItem $logsPath -Filter "*.log" -ErrorAction SilentlyContinue
    if ($logFiles) {
        Write-Host "✓ Logs encontrados:" -ForegroundColor Green
        foreach ($log in $logFiles) {
            Write-Host "  - $($log.Name)" -ForegroundColor Cyan
        }
    } else {
        Write-Host "⚠ Nenhum log encontrado ainda" -ForegroundColor Yellow
    }
    
} catch {
    Write-Host "ERRO: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host "`n=== CORRECAO CONCLUIDA ===" -ForegroundColor Green
Write-Host "Site: http://localhost:8080" -ForegroundColor Cyan
Write-Host "Swagger: http://localhost:8080/swagger" -ForegroundColor Cyan
Write-Host "Logs: $logsPath" -ForegroundColor Cyan
