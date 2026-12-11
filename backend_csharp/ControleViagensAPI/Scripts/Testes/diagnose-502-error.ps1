# Script para diagnosticar erro HTTP 502.5
# Execute como Administrador

Write-Host "=== DIAGNOSTICANDO ERRO HTTP 502.5 ===" -ForegroundColor Green

$publishPath = "C:\inetpub\wwwroot\ControleViagens"
$logsPath = Join-Path $publishPath "logs"

# 1. Verificar aplicação
Write-Host "`n1. Verificando aplicação..." -ForegroundColor Yellow
if (Test-Path $publishPath) {
    Write-Host "✓ Diretório da aplicação existe: $publishPath" -ForegroundColor Green
    
    $exePath = Join-Path $publishPath "ControleViagensAPI.exe"
    if (Test-Path $exePath) {
        Write-Host "✓ Executável existe: $exePath" -ForegroundColor Green
    } else {
        Write-Host "✗ Executável não existe: $exePath" -ForegroundColor Red
    }
} else {
    Write-Host "✗ Diretório da aplicação não existe: $publishPath" -ForegroundColor Red
}

# 2. Verificar .NET
Write-Host "`n2. Verificando .NET..." -ForegroundColor Yellow
try {
    $dotnetVersion = dotnet --version
    Write-Host "✓ .NET Version: $dotnetVersion" -ForegroundColor Green
    
    # Verificar se o runtime está instalado
    $runtimes = dotnet --list-runtimes
    $aspNetCoreRuntime = $runtimes | Where-Object { $_ -like "*Microsoft.AspNetCore.App*" }
    if ($aspNetCoreRuntime) {
        Write-Host "✓ ASP.NET Core Runtime instalado" -ForegroundColor Green
        $aspNetCoreRuntime | ForEach-Object { Write-Host "  - $_" -ForegroundColor Cyan }
    } else {
        Write-Host "✗ ASP.NET Core Runtime não encontrado" -ForegroundColor Red
    }
} catch {
    Write-Host "✗ .NET não encontrado" -ForegroundColor Red
}

# 3. Verificar dependências
Write-Host "`n3. Verificando dependências..." -ForegroundColor Yellow
$dependencies = @(
    "ControleViagensAPI.dll",
    "Microsoft.AspNetCore.App.dll",
    "Microsoft.EntityFrameworkCore.dll",
    "Pomelo.EntityFrameworkCore.MySql.dll",
    "BCrypt.Net-Next.dll",
    "QuestPDF.dll"
)

foreach ($dep in $dependencies) {
    $depPath = Join-Path $publishPath $dep
    if (Test-Path $depPath) {
        Write-Host "✓ $dep" -ForegroundColor Green
    } else {
        Write-Host "✗ $dep (FALTANDO)" -ForegroundColor Red
    }
}

# 4. Verificar configurações
Write-Host "`n4. Verificando configurações..." -ForegroundColor Yellow
$appSettingsPath = Join-Path $publishPath "appsettings.Production.json"
if (Test-Path $appSettingsPath) {
    Write-Host "✓ appsettings.Production.json existe" -ForegroundColor Green
    try {
        $appSettings = Get-Content $appSettingsPath | ConvertFrom-Json
        if ($appSettings.ConnectionStrings.DefaultConnection) {
            Write-Host "✓ String de conexão configurada" -ForegroundColor Green
            Write-Host "  Conexão: $($appSettings.ConnectionStrings.DefaultConnection)" -ForegroundColor Cyan
        } else {
            Write-Host "✗ String de conexão não configurada" -ForegroundColor Red
        }
    } catch {
        Write-Host "⚠ Erro ao ler appsettings.Production.json: $($_.Exception.Message)" -ForegroundColor Yellow
    }
} else {
    Write-Host "✗ appsettings.Production.json não existe" -ForegroundColor Red
}

# 5. Verificar web.config
Write-Host "`n5. Verificando web.config..." -ForegroundColor Yellow
$webConfigPath = Join-Path $publishPath "web.config"
if (Test-Path $webConfigPath) {
    Write-Host "✓ web.config existe" -ForegroundColor Green
    try {
        [xml]$webConfig = Get-Content $webConfigPath
        $aspNetCore = $webConfig.configuration.system.webServer.aspNetCore
        if ($aspNetCore) {
            Write-Host "  - ProcessPath: $($aspNetCore.processPath)" -ForegroundColor Cyan
            Write-Host "  - Arguments: $($aspNetCore.arguments)" -ForegroundColor Cyan
            Write-Host "  - HostingModel: $($aspNetCore.hostingModel)" -ForegroundColor Cyan
            Write-Host "  - StdoutLogEnabled: $($aspNetCore.stdoutLogEnabled)" -ForegroundColor Cyan
            Write-Host "  - StdoutLogFile: $($aspNetCore.stdoutLogFile)" -ForegroundColor Cyan
        }
    } catch {
        Write-Host "⚠ Erro ao ler web.config: $($_.Exception.Message)" -ForegroundColor Yellow
    }
} else {
    Write-Host "✗ web.config não existe" -ForegroundColor Red
}

# 6. Verificar logs
Write-Host "`n6. Verificando logs..." -ForegroundColor Yellow
if (Test-Path $logsPath) {
    $logFiles = Get-ChildItem $logsPath -Filter "*.log" -ErrorAction SilentlyContinue
    if ($logFiles) {
        Write-Host "✓ Logs encontrados:" -ForegroundColor Green
        foreach ($log in $logFiles) {
            Write-Host "  - $($log.Name) ($([math]::Round($log.Length/1KB, 2)) KB)" -ForegroundColor Cyan
            
            # Mostrar últimas linhas do log
            $logContent = Get-Content $log.FullName -Tail 10 -ErrorAction SilentlyContinue
            if ($logContent) {
                Write-Host "    Últimas linhas:" -ForegroundColor Gray
                $logContent | ForEach-Object { Write-Host "    $_" -ForegroundColor Gray }
            }
        }
    } else {
        Write-Host "⚠ Diretório de logs existe mas está vazio" -ForegroundColor Yellow
    }
} else {
    Write-Host "✗ Diretório de logs não existe: $logsPath" -ForegroundColor Red
}

# 7. Verificar Event Log
Write-Host "`n7. Verificando Event Log..." -ForegroundColor Yellow
try {
    $events = Get-WinEvent -LogName "Application" -MaxEvents 10 -ErrorAction SilentlyContinue | Where-Object { $_.ProviderName -like "*IIS*" -or $_.ProviderName -like "*ASP.NET*" }
    if ($events) {
        Write-Host "✓ Eventos recentes encontrados:" -ForegroundColor Green
        foreach ($event in $events) {
            Write-Host "  - $($event.TimeCreated): $($event.LevelDisplayName) - $($event.Message)" -ForegroundColor Cyan
        }
    } else {
        Write-Host "⚠ Nenhum evento recente encontrado" -ForegroundColor Yellow
    }
} catch {
    Write-Host "⚠ Erro ao verificar Event Log: $($_.Exception.Message)" -ForegroundColor Yellow
}

# 8. Testar execução direta
Write-Host "`n8. Testando execução direta..." -ForegroundColor Yellow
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

# 9. Verificar MySQL
Write-Host "`n9. Verificando MySQL..." -ForegroundColor Yellow
try {
    $mysqlVersion = mysql --version
    Write-Host "✓ MySQL encontrado: $mysqlVersion" -ForegroundColor Green
} catch {
    Write-Host "✗ MySQL não encontrado no PATH" -ForegroundColor Red
    Write-Host "Verifique se o MySQL está instalado e no PATH" -ForegroundColor Yellow
}

# 10. Verificar conectividade
Write-Host "`n10. Verificando conectividade..." -ForegroundColor Yellow
$ports = @(80, 8080, 8081)
foreach ($port in $ports) {
    try {
        $connection = Test-NetConnection -ComputerName localhost -Port $port -WarningAction SilentlyContinue
        if ($connection.TcpTestSucceeded) {
            Write-Host "✓ Porta $port está respondendo" -ForegroundColor Green
        } else {
            Write-Host "✗ Porta $port não está respondendo" -ForegroundColor Red
        }
    } catch {
        Write-Host "⚠ Erro ao testar porta $port" -ForegroundColor Yellow
    }
}

Write-Host "`n=== DIAGNÓSTICO CONCLUÍDO ===" -ForegroundColor Green

# Recomendações
Write-Host "`nRecomendações:" -ForegroundColor Yellow
Write-Host "1. Execute fix-502-error.ps1 para corrigir o problema" -ForegroundColor White
Write-Host "2. Verifique os logs em: $logsPath" -ForegroundColor White
Write-Host "3. Se persistir, use run-without-iis.ps1" -ForegroundColor White
