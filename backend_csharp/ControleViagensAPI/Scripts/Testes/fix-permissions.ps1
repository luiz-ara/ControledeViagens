# Script para corrigir permissões do .NET
# Execute como Administrador

Write-Host "=== CORRIGINDO PERMISSÕES DO .NET ===" -ForegroundColor Green

# 1. Criar diretório de perfil do sistema
Write-Host "`n1. Criando diretório de perfil do sistema..." -ForegroundColor Yellow
$systemProfilePath = "C:\WINDOWS\system32\config\systemprofile"
if (-not (Test-Path $systemProfilePath)) {
    try {
        New-Item -ItemType Directory -Path $systemProfilePath -Force | Out-Null
        Write-Host "✓ Diretório criado: $systemProfilePath" -ForegroundColor Green
    } catch {
        Write-Host "✗ Erro ao criar diretório: $($_.Exception.Message)" -ForegroundColor Red
    }
} else {
    Write-Host "✓ Diretório já existe: $systemProfilePath" -ForegroundColor Green
}

# 2. Configurar permissões
Write-Host "`n2. Configurando permissões..." -ForegroundColor Yellow
try {
    $acl = Get-Acl $systemProfilePath
    $accessRule = New-Object System.Security.AccessControl.FileSystemAccessRule("IIS_IUSRS", "FullControl", "ContainerInherit,ObjectInherit", "None", "Allow")
    $acl.SetAccessRule($accessRule)
    Set-Acl -Path $systemProfilePath -AclObject $acl
    Write-Host "✓ Permissões configuradas para IIS_IUSRS" -ForegroundColor Green
} catch {
    Write-Host "⚠ Erro ao configurar permissões: $($_.Exception.Message)" -ForegroundColor Yellow
}

# 3. Criar diretório .dotnet
Write-Host "`n3. Criando diretório .dotnet..." -ForegroundColor Yellow
$dotnetPath = Join-Path $systemProfilePath ".dotnet"
if (-not (Test-Path $dotnetPath)) {
    try {
        New-Item -ItemType Directory -Path $dotnetPath -Force | Out-Null
        Write-Host "✓ Diretório criado: $dotnetPath" -ForegroundColor Green
    } catch {
        Write-Host "✗ Erro ao criar diretório: $($_.Exception.Message)" -ForegroundColor Red
    }
} else {
    Write-Host "✓ Diretório já existe: $dotnetPath" -ForegroundColor Green
}

# 4. Configurar variáveis de ambiente
Write-Host "`n4. Configurando variáveis de ambiente..." -ForegroundColor Yellow
try {
    [Environment]::SetEnvironmentVariable("DOTNET_CLI_TELEMETRY_OPTOUT", "1", "Machine")
    [Environment]::SetEnvironmentVariable("DOTNET_SKIP_FIRST_TIME_EXPERIENCE", "1", "Machine")
    Write-Host "✓ Variáveis de ambiente configuradas" -ForegroundColor Green
} catch {
    Write-Host "⚠ Erro ao configurar variáveis: $($_.Exception.Message)" -ForegroundColor Yellow
}

# 5. Testar aplicação
Write-Host "`n5. Testando aplicação..." -ForegroundColor Yellow
$publishPath = "C:\inetpub\wwwroot\ControleViagens"
Set-Location $publishPath

try {
    $process = Start-Process -FilePath "dotnet" -ArgumentList "ControleViagensAPI.dll --urls=http://localhost:8081" -PassThru -WindowStyle Hidden
    Start-Sleep -Seconds 5
    
    if ($process.HasExited) {
        Write-Host "✗ Aplicação ainda falha (código: $($process.ExitCode))" -ForegroundColor Red
    } else {
        Write-Host "✓ Aplicação iniciou com sucesso!" -ForegroundColor Green
        Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    }
} catch {
    Write-Host "✗ Erro ao testar aplicação: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host "`n=== CORREÇÃO DE PERMISSÕES CONCLUÍDA ===" -ForegroundColor Green
