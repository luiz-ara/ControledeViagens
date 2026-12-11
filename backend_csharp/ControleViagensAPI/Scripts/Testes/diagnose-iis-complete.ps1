# Script completo de diagnóstico do IIS
# Execute como Administrador para diagnóstico completo

Write-Host "=== DIAGNOSTICO COMPLETO DO IIS ===" -ForegroundColor Green

# Verificar se está executando como administrador
$currentUser = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($currentUser)
$isAdmin = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if ($isAdmin) {
    Write-Host "✓ Executando como Administrador" -ForegroundColor Green
} else {
    Write-Host "⚠ Executando sem privilégios de Administrador" -ForegroundColor Yellow
}

# 1. Verificar sistema operacional
Write-Host "`n1. Informações do Sistema..." -ForegroundColor Yellow
$os = Get-CimInstance -ClassName Win32_OperatingSystem
Write-Host "Sistema: $($os.Caption) $($os.Version)" -ForegroundColor Cyan
Write-Host "Arquitetura: $($os.OSArchitecture)" -ForegroundColor Cyan

# 2. Verificar .NET
Write-Host "`n2. Verificando .NET..." -ForegroundColor Yellow
try {
    $dotnetVersion = dotnet --version
    Write-Host "✓ .NET Version: $dotnetVersion" -ForegroundColor Green
    
    # Verificar runtimes instalados
    $runtimes = dotnet --list-runtimes
    Write-Host "Runtimes instalados:" -ForegroundColor Cyan
    $runtimes | ForEach-Object { Write-Host "  - $_" -ForegroundColor Gray }
} catch {
    Write-Host "✗ .NET não encontrado" -ForegroundColor Red
}

# 3. Verificar IIS
Write-Host "`n3. Verificando IIS..." -ForegroundColor Yellow
if ($isAdmin) {
    try {
        $iisFeatures = Get-WindowsOptionalFeature -Online -FeatureName IIS-WebServer -ErrorAction SilentlyContinue
        if ($iisFeatures -and $iisFeatures.State -eq "Enabled") {
            Write-Host "✓ IIS habilitado" -ForegroundColor Green
        } else {
            Write-Host "✗ IIS não habilitado" -ForegroundColor Red
        }
    } catch {
        Write-Host "⚠ Não foi possível verificar IIS" -ForegroundColor Yellow
    }
} else {
    Write-Host "⚠ Não é possível verificar IIS sem privilégios de Administrador" -ForegroundColor Yellow
}

# Verificar serviço IIS
try {
    $iisService = Get-Service W3SVC -ErrorAction SilentlyContinue
    if ($iisService) {
        Write-Host "Serviço IIS: $($iisService.Status)" -ForegroundColor Cyan
    } else {
        Write-Host "✗ Serviço IIS não encontrado" -ForegroundColor Red
    }
} catch {
    Write-Host "⚠ Erro ao verificar serviço IIS" -ForegroundColor Yellow
}

# 4. Verificar módulos ASP.NET Core
Write-Host "`n4. Verificando módulos ASP.NET Core..." -ForegroundColor Yellow
$aspNetCoreModules = Get-WmiObject -Class Win32_Product | Where-Object {$_.Name -like "*ASP.NET Core Module*"}
if ($aspNetCoreModules) {
    Write-Host "✓ Módulos encontrados:" -ForegroundColor Green
    foreach ($module in $aspNetCoreModules) {
        Write-Host "  - $($module.Name) v$($module.Version)" -ForegroundColor Cyan
    }
} else {
    Write-Host "✗ Nenhum módulo ASP.NET Core encontrado" -ForegroundColor Red
}

# 5. Verificar aplicação
Write-Host "`n5. Verificando aplicação..." -ForegroundColor Yellow
$publishPath = "C:\inetpub\wwwroot\ControleViagens"
if (Test-Path $publishPath) {
    Write-Host "✓ Diretório da aplicação existe: $publishPath" -ForegroundColor Green
    
    # Verificar arquivos essenciais
    $essentialFiles = @("ControleViagensAPI.exe", "web.config", "appsettings.Production.json")
    foreach ($file in $essentialFiles) {
        $filePath = Join-Path $publishPath $file
        if (Test-Path $filePath) {
            Write-Host "✓ $file" -ForegroundColor Green
        } else {
            Write-Host "✗ $file (FALTANDO)" -ForegroundColor Red
        }
    }
    
    # Verificar web.config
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
            }
        } catch {
            Write-Host "⚠ Erro ao ler web.config: $($_.Exception.Message)" -ForegroundColor Yellow
        }
    } else {
        Write-Host "✗ web.config não existe" -ForegroundColor Red
    }
    
    # Verificar logs
    $logsPath = Join-Path $publishPath "logs"
    if (Test-Path $logsPath) {
        $logFiles = Get-ChildItem $logsPath -Filter "*.log" -ErrorAction SilentlyContinue
        if ($logFiles) {
            Write-Host "✓ Logs encontrados:" -ForegroundColor Green
            foreach ($log in $logFiles) {
                Write-Host "  - $($log.Name) ($([math]::Round($log.Length/1KB, 2)) KB)" -ForegroundColor Cyan
            }
        } else {
            Write-Host "⚠ Diretório de logs existe mas está vazio" -ForegroundColor Yellow
        }
    } else {
        Write-Host "✗ Diretório de logs não existe" -ForegroundColor Red
    }
} else {
    Write-Host "✗ Diretório da aplicação não existe: $publishPath" -ForegroundColor Red
}

# 6. Verificar conectividade
Write-Host "`n6. Verificando conectividade..." -ForegroundColor Yellow
$ports = @(80, 8080, 5000)
foreach ($port in $ports) {
    try {
        $connection = Test-NetConnection -ComputerName localhost -Port $port -WarningAction SilentlyContinue
        if ($connection.TcpTestSucceeded) {
            Write-Host "✓ Porta $port está respondendo" -ForegroundColor Green
            
            # Testar HTTP
            try {
                $response = Invoke-WebRequest -Uri "http://localhost:$port" -TimeoutSec 5 -ErrorAction Stop
                Write-Host "  - HTTP Status: $($response.StatusCode)" -ForegroundColor Cyan
            } catch {
                Write-Host "  - HTTP Error: $($_.Exception.Message)" -ForegroundColor Red
            }
        } else {
            Write-Host "✗ Porta $port não está respondendo" -ForegroundColor Red
        }
    } catch {
        Write-Host "⚠ Erro ao testar porta $port" -ForegroundColor Yellow
    }
}

# 7. Verificar módulos registrados no IIS (apenas como admin)
if ($isAdmin) {
    Write-Host "`n7. Verificando módulos registrados no IIS..." -ForegroundColor Yellow
    try {
        $appcmdPath = "C:\Windows\System32\inetsrv\appcmd.exe"
        if (Test-Path $appcmdPath) {
            $registeredModules = & $appcmdPath list modules 2>$null
            if ($registeredModules -match "AspNetCoreModule") {
                Write-Host "✓ AspNetCoreModule registrado" -ForegroundColor Green
            } else {
                Write-Host "✗ AspNetCoreModule não registrado" -ForegroundColor Red
            }
            
            if ($registeredModules -match "AspNetCoreModuleV2") {
                Write-Host "✓ AspNetCoreModuleV2 registrado" -ForegroundColor Green
            } else {
                Write-Host "✗ AspNetCoreModuleV2 não registrado" -ForegroundColor Red
            }
        } else {
            Write-Host "✗ appcmd.exe não encontrado" -ForegroundColor Red
        }
    } catch {
        Write-Host "⚠ Erro ao verificar módulos registrados" -ForegroundColor Yellow
    }
}

# 8. Recomendações
Write-Host "`n8. Recomendações..." -ForegroundColor Yellow
Write-Host "Se houver problemas:" -ForegroundColor Cyan
Write-Host "1. Execute install-hosting-bundle.ps1 como Administrador" -ForegroundColor White
Write-Host "2. Execute fix-iis-modules.ps1 como Administrador" -ForegroundColor White
Write-Host "3. Se ainda não funcionar, use run-without-iis.ps1" -ForegroundColor White

Write-Host "`n=== DIAGNOSTICO CONCLUIDO ===" -ForegroundColor Green
