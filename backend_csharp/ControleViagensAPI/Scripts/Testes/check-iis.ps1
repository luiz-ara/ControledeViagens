# Script para verificar configuração do IIS
param(
    [string]$SiteName = "Default Web Site"
)

Write-Host "=========================================" -ForegroundColor Yellow
Write-Host "VERIFICANDO CONFIGURAÇÃO DO IIS" -ForegroundColor Yellow
Write-Host "=========================================" -ForegroundColor Yellow
Write-Host ""

Import-Module WebAdministration

try {
    # Listar todos os sites
    Write-Host "Sites configurados:" -ForegroundColor Cyan
    Get-Website | Format-Table Name, State, PhysicalPath, @{Label="Bindings"; Expression={($_.bindings.collection | ForEach-Object { "$($_.protocol)://$($_.bindingInformation)" }) -join ", "}} -AutoSize
    
    Write-Host "`nVirtual Directories em '$SiteName':" -ForegroundColor Cyan
    $defaultSite = Get-Website -Name $SiteName
    
    if ($defaultSite) {
        $virtualDirs = Get-WebVirtualDirectory -Site $SiteName
        
        if ($virtualDirs) {
            foreach ($vdir in $virtualDirs) {
                $appPool = $null
                try {
                    $appPool = Get-ItemProperty -Path "IIS:\Sites\$SiteName\$($vdir.Path)" -Name applicationPool -ErrorAction SilentlyContinue
                    $appPool = $appPool.applicationPool
                } catch {
                    $appPool = "N/A"
                }
                
                Write-Host "  - Path: $($vdir.Path)" -ForegroundColor White
                Write-Host "    PhysicalPath: $($vdir.PhysicalPath)" -ForegroundColor Gray
                Write-Host "    ApplicationPool: $appPool" -ForegroundColor Gray
                Write-Host ""
            }
        } else {
            Write-Host "  Nenhum Virtual Directory encontrado" -ForegroundColor Yellow
        }
        
        # Verificar Application Pool do site
        $appPool = (Get-ItemProperty -Path "IIS:\Sites\$SiteName" -Name applicationPool).applicationPool
        Write-Host "Application Pool do site: $appPool" -ForegroundColor Cyan
        
        # Verificar se web.config existe em cada virtual directory
        Write-Host "`nVerificando web.config:" -ForegroundColor Cyan
        foreach ($vdir in $virtualDirs) {
            $webConfigPath = Join-Path $vdir.PhysicalPath "web.config"
            if (Test-Path $webConfigPath) {
                Write-Host "  ✓ $($vdir.Path) - web.config existe" -ForegroundColor Green
                
                # Ver se tem arquivos do frontend
                $indexHtmlPath = Join-Path $vdir.PhysicalPath "wwwroot\index.html"
                if (Test-Path $indexHtmlPath) {
                    Write-Host "    ✓ index.html existe" -ForegroundColor Green
                } else {
                    Write-Host "    ✗ index.html NÃO existe" -ForegroundColor Red
                }
            } else {
                Write-Host "  ✗ $($vdir.Path) - web.config NÃO existe" -ForegroundColor Red
            }
        }
        
    } else {
        Write-Host "Site '$SiteName' não encontrado!" -ForegroundColor Red
    }
    
    Write-Host "`n=========================================" -ForegroundColor Green
    Write-Host "VERIFICAÇÃO CONCLUÍDA" -ForegroundColor Green
    Write-Host "=========================================" -ForegroundColor Green
    
} catch {
    Write-Error "Erro durante a verificação: $($_.Exception.Message)"
    exit 1
}
