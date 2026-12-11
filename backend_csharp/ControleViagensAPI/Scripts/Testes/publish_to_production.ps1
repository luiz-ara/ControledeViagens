# Script PowerShell para publicação do backend em produção
# Este script compila e publica a aplicação .NET Core para IIS

param(
    [string]$OutputPath = "C:\inetpub\wwwroot\ControleViagens",
    [string]$Configuration = "Release",
    [switch]$Force = $false
)

Write-Host "=========================================" -ForegroundColor Yellow
Write-Host "PUBLICAÇÃO DO BACKEND PARA PRODUÇÃO" -ForegroundColor Yellow
Write-Host "=========================================" -ForegroundColor Yellow
Write-Host ""

# Verificar se o diretório de destino existe
if (-not (Test-Path $OutputPath)) {
    Write-Host "Criando diretório de destino: $OutputPath" -ForegroundColor Cyan
    New-Item -ItemType Directory -Path $OutputPath -Force | Out-Null
}

# Verificar se já existe uma versão anterior
if ((Test-Path "$OutputPath\ControleViagensAPI.dll") -and -not $Force) {
    Write-Host "ATENÇÃO: Já existe uma versão anterior em $OutputPath" -ForegroundColor Red
    Write-Host "Use -Force para sobrescrever" -ForegroundColor Red
    $confirmation = Read-Host "Digite 'SIM' para continuar mesmo assim"
    if ($confirmation -ne "SIM") {
        Write-Host "Operação cancelada pelo usuário." -ForegroundColor Yellow
        exit 0
    }
}

try {
    # Navegar para o diretório do projeto
    $projectPath = "C:\Temp\Luiz_Prog\ControleViagens\backend_csharp\ControleViagensAPI"
    Set-Location $projectPath
    
    Write-Host "Compilando projeto em modo $Configuration..." -ForegroundColor Cyan
    
    # Limpar builds anteriores
    Write-Host "Limpando builds anteriores..." -ForegroundColor Yellow
    dotnet clean --configuration $Configuration
    
    # Restaurar dependências
    Write-Host "Restaurando dependências..." -ForegroundColor Yellow
    dotnet restore
    
    # Publicar para produção
    Write-Host "Publicando para produção..." -ForegroundColor Yellow
    dotnet publish --configuration $Configuration --output $OutputPath --self-contained false --runtime win-x64
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "Publicação concluída com sucesso!" -ForegroundColor Green
        
        # Verificar arquivos essenciais
        $essentialFiles = @(
            "ControleViagensAPI.dll",
            "ControleViagensAPI.exe",
            "appsettings.json",
            "appsettings.Production.json"
        )
        
        Write-Host "`nVerificando arquivos essenciais..." -ForegroundColor Cyan
        foreach ($file in $essentialFiles) {
            if (Test-Path "$OutputPath\$file") {
                Write-Host "  ✓ $file" -ForegroundColor Green
            } else {
                Write-Host "  ✗ $file (FALTANDO)" -ForegroundColor Red
            }
        }
        
        # Verificar se o frontend foi copiado
        if (Test-Path "$OutputPath\wwwroot\index.html") {
            Write-Host "  ✓ Frontend (wwwroot)" -ForegroundColor Green
        } else {
            Write-Host "  ✗ Frontend não encontrado em wwwroot" -ForegroundColor Red
        }
        
        Write-Host "`n=========================================" -ForegroundColor Green
        Write-Host "PUBLICAÇÃO CONCLUÍDA!" -ForegroundColor Green
        Write-Host "=========================================" -ForegroundColor Green
        Write-Host ""
        Write-Host "Próximos passos:" -ForegroundColor Cyan
        Write-Host "1. Configurar appsettings.Production.json" -ForegroundColor White
        Write-Host "2. Executar script de limpeza do banco" -ForegroundColor White
        Write-Host "3. Reiniciar aplicação no IIS" -ForegroundColor White
        Write-Host "4. Testar acesso à aplicação" -ForegroundColor White
        
    } else {
        Write-Error "Erro durante a publicação. Código de saída: $LASTEXITCODE"
        exit 1
    }
    
} catch {
    Write-Error "Erro durante a publicação: $($_.Exception.Message)"
    exit 1
} finally {
    # Voltar ao diretório original
    Set-Location "C:\Temp\Luiz_Prog\ControleViagens"
}