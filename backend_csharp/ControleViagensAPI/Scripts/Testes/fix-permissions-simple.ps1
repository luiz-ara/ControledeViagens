# Script simples para corrigir permissões do .NET
Write-Host "=== CORRIGINDO PERMISSÕES DO .NET ===" -ForegroundColor Green

# 1. Criar diretório de perfil do sistema
Write-Host "`n1. Criando diretório de perfil do sistema..." -ForegroundColor Yellow
$systemProfilePath = "C:\WINDOWS\system32\config\systemprofile"
if (-not (Test-Path $systemProfilePath)) {
    New-Item -ItemType Directory -Path $systemProfilePath -Force | Out-Null
    Write-Host "✓ Diretório criado" -ForegroundColor Green
} else {
    Write-Host "✓ Diretório já existe" -ForegroundColor Green
}

# 2. Criar diretório .dotnet
Write-Host "`n2. Criando diretório .dotnet..." -ForegroundColor Yellow
$dotnetPath = Join-Path $systemProfilePath ".dotnet"
if (-not (Test-Path $dotnetPath)) {
    New-Item -ItemType Directory -Path $dotnetPath -Force | Out-Null
    Write-Host "✓ Diretório criado" -ForegroundColor Green
} else {
    Write-Host "✓ Diretório já existe" -ForegroundColor Green
}

# 3. Configurar variáveis de ambiente
Write-Host "`n3. Configurando variáveis de ambiente..." -ForegroundColor Yellow
[Environment]::SetEnvironmentVariable("DOTNET_CLI_TELEMETRY_OPTOUT", "1", "Machine")
[Environment]::SetEnvironmentVariable("DOTNET_SKIP_FIRST_TIME_EXPERIENCE", "1", "Machine")
Write-Host "✓ Variáveis configuradas" -ForegroundColor Green

# 4. Testar aplicação
Write-Host "`n4. Testando aplicação..." -ForegroundColor Yellow
$publishPath = "C:\inetpub\wwwroot\ControleViagens"
Set-Location $publishPath

$process = Start-Process -FilePath "dotnet" -ArgumentList "ControleViagensAPI.dll --urls=http://localhost:8081" -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 5

if ($process.HasExited) {
    Write-Host "✗ Aplicação ainda falha" -ForegroundColor Red
} else {
    Write-Host "✓ Aplicação iniciou com sucesso!" -ForegroundColor Green
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
}

Write-Host "`n=== CORREÇÃO CONCLUÍDA ===" -ForegroundColor Green
