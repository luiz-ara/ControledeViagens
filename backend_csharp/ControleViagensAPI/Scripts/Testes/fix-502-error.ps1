# Script para corrigir erro HTTP 502.5 - ANCM Out-Of-Process Startup Failure
# Execute como Administrador

Write-Host "=== CORRIGINDO ERRO HTTP 502.5 ===" -ForegroundColor Green

$publishPath = "C:\inetpub\wwwroot\ControleViagens"
$logsPath = Join-Path $publishPath "logs"

# 1. Verificar se a aplicação existe
Write-Host "`n1. Verificando aplicação..." -ForegroundColor Yellow
if (-not (Test-Path $publishPath)) {
    Write-Host "ERRO: Diretório da aplicação não encontrado: $publishPath" -ForegroundColor Red
    exit 1
}

$exePath = Join-Path $publishPath "ControleViagensAPI.exe"
if (-not (Test-Path $exePath)) {
    Write-Host "ERRO: Executável não encontrado: $exePath" -ForegroundColor Red
    exit 1
}

Write-Host "✓ Aplicação encontrada: $exePath" -ForegroundColor Green

# 2. Criar diretório de logs
Write-Host "`n2. Criando diretório de logs..." -ForegroundColor Yellow
if (-not (Test-Path $logsPath)) {
    New-Item -ItemType Directory -Path $logsPath -Force | Out-Null
}
Write-Host "✓ Diretório de logs: $logsPath" -ForegroundColor Green

# 3. Testar execução direta da aplicação
Write-Host "`n3. Testando execução direta da aplicação..." -ForegroundColor Yellow
Set-Location $publishPath

try {
    # Executar aplicação em background para teste
    $process = Start-Process -FilePath "dotnet" -ArgumentList "ControleViagensAPI.dll --urls=http://localhost:8081" -PassThru -WindowStyle Hidden
    Start-Sleep -Seconds 5
    
    if ($process.HasExited) {
        Write-Host "✗ Aplicação falhou ao iniciar (código: $($process.ExitCode))" -ForegroundColor Red
    } else {
        Write-Host "✓ Aplicação iniciou com sucesso" -ForegroundColor Green
        Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    }
} catch {
    Write-Host "✗ Erro ao testar aplicação: $($_.Exception.Message)" -ForegroundColor Red
}

# 4. Verificar dependências
Write-Host "`n4. Verificando dependências..." -ForegroundColor Yellow
$dependencies = @(
    "ControleViagensAPI.dll",
    "Microsoft.AspNetCore.App.dll",
    "Microsoft.EntityFrameworkCore.dll",
    "Pomelo.EntityFrameworkCore.MySql.dll"
)

foreach ($dep in $dependencies) {
    $depPath = Join-Path $publishPath $dep
    if (Test-Path $depPath) {
        Write-Host "✓ $dep" -ForegroundColor Green
    } else {
        Write-Host "✗ $dep (FALTANDO)" -ForegroundColor Red
    }
}

# 5. Verificar configurações
Write-Host "`n5. Verificando configurações..." -ForegroundColor Yellow
$appSettingsPath = Join-Path $publishPath "appsettings.Production.json"
if (Test-Path $appSettingsPath) {
    Write-Host "✓ appsettings.Production.json existe" -ForegroundColor Green
    try {
        $appSettings = Get-Content $appSettingsPath | ConvertFrom-Json
        if ($appSettings.ConnectionStrings.DefaultConnection) {
            Write-Host "✓ String de conexão configurada" -ForegroundColor Green
        } else {
            Write-Host "✗ String de conexão não configurada" -ForegroundColor Red
        }
    } catch {
        Write-Host "⚠ Erro ao ler appsettings.Production.json" -ForegroundColor Yellow
    }
} else {
    Write-Host "✗ appsettings.Production.json não existe" -ForegroundColor Red
}

# 6. Criar web.config com configurações de debug
Write-Host "`n6. Criando web.config com debug habilitado..." -ForegroundColor Yellow
$webConfigContent = @"
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <system.webServer>
    <handlers>
      <add name="aspNetCore" path="*" verb="*" modules="AspNetCoreModuleV2" resourceType="Unspecified" />
    </handlers>
    <aspNetCore processPath="dotnet" arguments=".\ControleViagensAPI.dll" stdoutLogEnabled="true" stdoutLogFile=".\logs\stdout" hostingModel="outofprocess" startupTimeLimit="120" shutdownTimeLimit="10">
      <environmentVariables>
        <environmentVariable name="ASPNETCORE_ENVIRONMENT" value="Production" />
        <environmentVariable name="ASPNETCORE_URLS" value="http://localhost:8080" />
      </environmentVariables>
    </aspNetCore>
  </system.webServer>
</configuration>
"@

$webConfigPath = Join-Path $publishPath "web.config"
$webConfigContent | Out-File -FilePath $webConfigPath -Encoding UTF8 -Force
Write-Host "✓ web.config criado com debug habilitado" -ForegroundColor Green

# 7. Configurar permissões
Write-Host "`n7. Configurando permissões..." -ForegroundColor Yellow
try {
    $acl = Get-Acl $publishPath
    $accessRule = New-Object System.Security.AccessControl.FileSystemAccessRule("IIS_IUSRS", "FullControl", "ContainerInherit,ObjectInherit", "None", "Allow")
    $acl.SetAccessRule($accessRule)
    Set-Acl -Path $publishPath -AclObject $acl
    Write-Host "✓ Permissões configuradas" -ForegroundColor Green
} catch {
    Write-Host "⚠ Erro ao configurar permissões: $($_.Exception.Message)" -ForegroundColor Yellow
}

# 8. Reiniciar IIS
Write-Host "`n8. Reiniciando IIS..." -ForegroundColor Yellow
try {
    Stop-Service W3SVC -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 3
    Start-Service W3SVC -ErrorAction SilentlyContinue
    Write-Host "✓ IIS reiniciado" -ForegroundColor Green
} catch {
    Write-Host "⚠ Erro ao reiniciar IIS: $($_.Exception.Message)" -ForegroundColor Yellow
}

# 9. Aguardar inicialização
Write-Host "`n9. Aguardando inicialização..." -ForegroundColor Yellow
Start-Sleep -Seconds 10

# 10. Verificar logs
Write-Host "`n10. Verificando logs..." -ForegroundColor Yellow
$logFiles = Get-ChildItem $logsPath -Filter "*.log" -ErrorAction SilentlyContinue
if ($logFiles) {
    Write-Host "✓ Logs encontrados:" -ForegroundColor Green
    foreach ($log in $logFiles) {
        Write-Host "  - $($log.Name)" -ForegroundColor Cyan
        # Mostrar últimas linhas do log
        $logContent = Get-Content $log.FullName -Tail 5 -ErrorAction SilentlyContinue
        if ($logContent) {
            Write-Host "    Últimas linhas:" -ForegroundColor Gray
            $logContent | ForEach-Object { Write-Host "    $_" -ForegroundColor Gray }
        }
    }
} else {
    Write-Host "⚠ Nenhum log encontrado ainda" -ForegroundColor Yellow
}

# 11. Testar conectividade
Write-Host "`n11. Testando conectividade..." -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "http://localhost:8080" -TimeoutSec 15 -ErrorAction Stop
    Write-Host "✓ Site respondendo: Status $($response.StatusCode)" -ForegroundColor Green
} catch {
    Write-Host "✗ Site não está respondendo: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "Verifique os logs em: $logsPath" -ForegroundColor Yellow
}

Write-Host "`n=== CORREÇÃO CONCLUÍDA ===" -ForegroundColor Green
Write-Host "Site: http://localhost:8080" -ForegroundColor Cyan
Write-Host "Logs: $logsPath" -ForegroundColor Cyan

Write-Host "`nSe ainda não funcionar, execute o script de diagnóstico:" -ForegroundColor Yellow
Write-Host ".\diagnose-502-error.ps1" -ForegroundColor Cyan