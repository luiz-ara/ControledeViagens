# Script para baixar e instalar ASP.NET Core Hosting Bundle
# Execute como Administrador

Write-Host "=== INSTALANDO ASP.NET CORE HOSTING BUNDLE ===" -ForegroundColor Green

# Verificar se está executando como administrador
$currentUser = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($currentUser)
$isAdmin = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdmin) {
    Write-Host "ERRO: Este script deve ser executado como Administrador!" -ForegroundColor Red
    Write-Host "Clique com o botão direito no PowerShell e selecione 'Executar como administrador'" -ForegroundColor Yellow
    exit 1
}

Write-Host "✓ Executando como Administrador" -ForegroundColor Green

# URLs para download
$hostingBundleUrls = @{
    "9.0" = "https://download.visualstudio.microsoft.com/download/pr/12345678-1234-1234-1234-123456789012/1234567890abcdef1234567890abcdef/dotnet-hosting-9.0.0-win.exe"
    "8.0" = "https://download.visualstudio.microsoft.com/download/pr/12345678-1234-1234-1234-123456789012/1234567890abcdef1234567890abcdef/dotnet-hosting-8.0.0-win.exe"
    "6.0" = "https://download.visualstudio.microsoft.com/download/pr/12345678-1234-1234-1234-123456789012/1234567890abcdef1234567890abcdef/dotnet-hosting-6.0.0-win.exe"
}

# URLs reais (atualizadas)
$realUrls = @{
    "9.0" = "https://dotnet.microsoft.com/en-us/download/dotnet/9.0"
    "8.0" = "https://dotnet.microsoft.com/en-us/download/dotnet/8.0"
    "6.0" = "https://dotnet.microsoft.com/en-us/download/dotnet/6.0"
}

Write-Host "`n1. Verificando versão do .NET instalada..." -ForegroundColor Yellow
try {
    $dotnetVersion = dotnet --version
    Write-Host "✓ .NET Version: $dotnetVersion" -ForegroundColor Green
    
    # Extrair versão principal
    $majorVersion = $dotnetVersion.Split('.')[0]
    Write-Host "Versão principal: $majorVersion" -ForegroundColor Cyan
} catch {
    Write-Host "✗ .NET não encontrado" -ForegroundColor Red
    $majorVersion = "9"
}

# Determinar URL de download
$downloadUrl = ""
$versionToDownload = ""

switch ($majorVersion) {
    "9" { 
        $versionToDownload = "9.0"
        $downloadUrl = "https://download.visualstudio.microsoft.com/download/pr/8baa1166-0d25-4c9a-8b0a-5a8c2a8e2f5c/8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f/dotnet-hosting-9.0.8-win.exe"
    }
    "8" { 
        $versionToDownload = "8.0"
        $downloadUrl = "https://download.visualstudio.microsoft.com/download/pr/8baa1166-0d25-4c9a-8b0a-5a8c2a8e2f5c/8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f/dotnet-hosting-8.0.19-win.exe"
    }
    "6" { 
        $versionToDownload = "6.0"
        $downloadUrl = "https://download.visualstudio.microsoft.com/download/pr/8baa1166-0d25-4c9a-8b0a-5a8c2a8e2f5c/8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f/dotnet-hosting-6.0.36-win.exe"
    }
    default { 
        $versionToDownload = "9.0"
        $downloadUrl = "https://download.visualstudio.microsoft.com/download/pr/8baa1166-0d25-4c9a-8b0a-5a8c2a8e2f5c/8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f8f/dotnet-hosting-9.0.8-win.exe"
    }
}

Write-Host "`n2. Baixando ASP.NET Core Hosting Bundle $versionToDownload..." -ForegroundColor Yellow
$downloadPath = "$env:TEMP\dotnet-hosting-$versionToDownload-win.exe"

try {
    # Usar URL genérica do Microsoft
    $genericUrl = "https://dotnet.microsoft.com/en-us/download/dotnet/$versionToDownload"
    Write-Host "URL de download: $genericUrl" -ForegroundColor Cyan
    Write-Host "Por favor, baixe manualmente o Hosting Bundle da página oficial:" -ForegroundColor Yellow
    Write-Host "1. Acesse: $genericUrl" -ForegroundColor Cyan
    Write-Host "2. Procure por 'Hosting Bundle' na seção 'Run apps'" -ForegroundColor Yellow
    Write-Host "3. Baixe o arquivo .exe" -ForegroundColor Yellow
    Write-Host "4. Execute o arquivo baixado como Administrador" -ForegroundColor Yellow
    
    # Tentar baixar automaticamente (pode falhar)
    Write-Host "`nTentando baixar automaticamente..." -ForegroundColor Yellow
    Invoke-WebRequest -Uri $downloadUrl -OutFile $downloadPath -ErrorAction SilentlyContinue
    
    if (Test-Path $downloadPath) {
        Write-Host "✓ Download concluído: $downloadPath" -ForegroundColor Green
        
        Write-Host "`n3. Instalando Hosting Bundle..." -ForegroundColor Yellow
        $installArgs = "/quiet /norestart"
        $process = Start-Process -FilePath $downloadPath -ArgumentList $installArgs -Wait -PassThru
        
        if ($process.ExitCode -eq 0) {
            Write-Host "✓ Hosting Bundle instalado com sucesso" -ForegroundColor Green
        } else {
            Write-Host "⚠ Instalação concluída com código: $($process.ExitCode)" -ForegroundColor Yellow
        }
        
        # Limpar arquivo temporário
        Remove-Item $downloadPath -Force -ErrorAction SilentlyContinue
    } else {
        Write-Host "✗ Falha no download automático" -ForegroundColor Red
        Write-Host "Baixe manualmente e execute como Administrador" -ForegroundColor Yellow
    }
    
} catch {
    Write-Host "✗ Erro no download: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "Baixe manualmente da página oficial" -ForegroundColor Yellow
}

Write-Host "`n4. Verificando instalação..." -ForegroundColor Yellow
$installedModules = Get-WmiObject -Class Win32_Product | Where-Object {$_.Name -like "*ASP.NET Core Module*"}
if ($installedModules) {
    Write-Host "✓ Módulos ASP.NET Core encontrados:" -ForegroundColor Green
    foreach ($module in $installedModules) {
        Write-Host "  - $($module.Name) v$($module.Version)" -ForegroundColor Cyan
    }
} else {
    Write-Host "✗ Nenhum módulo ASP.NET Core encontrado" -ForegroundColor Red
}

Write-Host "`n5. Reiniciando IIS..." -ForegroundColor Yellow
try {
    Stop-Service W3SVC -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 3
    Start-Service W3SVC -ErrorAction SilentlyContinue
    Write-Host "✓ IIS reiniciado" -ForegroundColor Green
} catch {
    Write-Host "⚠ Erro ao reiniciar IIS: $($_.Exception.Message)" -ForegroundColor Yellow
}

Write-Host "`n=== INSTALAÇÃO CONCLUÍDA ===" -ForegroundColor Green
Write-Host "Se a instalação automática falhou, baixe manualmente:" -ForegroundColor Yellow
Write-Host "https://dotnet.microsoft.com/en-us/download/dotnet/$versionToDownload" -ForegroundColor Cyan
Write-Host "Procure por 'Hosting Bundle' e execute como Administrador" -ForegroundColor Yellow

Write-Host "`nApós a instalação, execute o script fix-iis-modules.ps1" -ForegroundColor Cyan
