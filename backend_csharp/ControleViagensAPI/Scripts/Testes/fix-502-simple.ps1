# Script simples para corrigir erro HTTP 502.5
Write-Host "=== CORRIGINDO ERRO HTTP 502.5 ===" -ForegroundColor Green

$publishPath = "C:\inetpub\wwwroot\ControleViagens"
$logsPath = "$publishPath\logs"

# 1. Verificar aplicação
Write-Host "`n1. Verificando aplicação..." -ForegroundColor Yellow
if (Test-Path $publishPath) {
    Write-Host "✓ Diretório da aplicação existe" -ForegroundColor Green
} else {
    Write-Host "✗ Diretório da aplicação não existe" -ForegroundColor Red
    exit 1
}

# 2. Criar logs
Write-Host "`n2. Criando diretório de logs..." -ForegroundColor Yellow
if (-not (Test-Path $logsPath)) {
    New-Item -ItemType Directory -Path $logsPath -Force | Out-Null
}
Write-Host "✓ Diretório de logs criado" -ForegroundColor Green

# 3. Criar web.config
Write-Host "`n3. Criando web.config..." -ForegroundColor Yellow
$webConfigPath = "$publishPath\web.config"

$webConfigContent = '<?xml version="1.0" encoding="utf-8"?>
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
</configuration>'

$webConfigContent | Out-File -FilePath $webConfigPath -Encoding UTF8 -Force
Write-Host "✓ web.config criado" -ForegroundColor Green

# 4. Testar aplicação diretamente
Write-Host "`n4. Testando aplicação diretamente..." -ForegroundColor Yellow
Set-Location $publishPath

$process = Start-Process -FilePath "dotnet" -ArgumentList "ControleViagensAPI.dll --urls=http://localhost:8081" -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 3

if ($process.HasExited) {
    Write-Host "✗ Aplicação falhou ao iniciar" -ForegroundColor Red
} else {
    Write-Host "✓ Aplicação iniciou com sucesso" -ForegroundColor Green
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
}

# 5. Reiniciar IIS
Write-Host "`n5. Reiniciando IIS..." -ForegroundColor Yellow
try {
    iisreset /stop
    Start-Sleep -Seconds 3
    iisreset /start
    Write-Host "✓ IIS reiniciado" -ForegroundColor Green
} catch {
    Write-Host "⚠ Erro ao reiniciar IIS" -ForegroundColor Yellow
}

# 6. Aguardar e testar
Write-Host "`n6. Aguardando inicialização..." -ForegroundColor Yellow
Start-Sleep -Seconds 10

Write-Host "`n7. Testando conectividade..." -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "http://localhost:8080" -TimeoutSec 10
    Write-Host "✓ Site respondendo: Status $($response.StatusCode)" -ForegroundColor Green
} catch {
    Write-Host "✗ Site não está respondendo" -ForegroundColor Red
    Write-Host "Verifique os logs em: $logsPath" -ForegroundColor Yellow
}

Write-Host "`n=== CORREÇÃO CONCLUÍDA ===" -ForegroundColor Green
Write-Host "Site: http://localhost:8080" -ForegroundColor Cyan
Write-Host "Logs: $logsPath" -ForegroundColor Cyan
