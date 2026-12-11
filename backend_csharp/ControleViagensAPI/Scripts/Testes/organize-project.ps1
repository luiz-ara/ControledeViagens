Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

. "$PSScriptRoot\deploy.config.ps1"

$apiRoot = $ProjectRoot
$projRoot = Split-Path -Parent $apiRoot
$archive = Join-Path $projRoot "_archive"
if (-not (Test-Path $archive)) { New-Item -ItemType Directory -Path $archive | Out-Null }

$timestamp = Get-Date -Format yyyyMMdd_HHmm
$baseName = "cleanup_$timestamp"
$dest = Join-Path $archive $baseName
if (Test-Path $dest) {
    $suffix = 1
    while (Test-Path (Join-Path $archive ("${baseName}_$suffix"))) { $suffix++ }
    $dest = Join-Path $archive ("${baseName}_$suffix")
}
New-Item -ItemType Directory -Path $dest | Out-Null

# Pastas/arquivos considerados descartáveis no repo local
$frontendRoot = Join-Path $projRoot "frontend"

$candidates = @()
$candidates += (Join-Path $apiRoot "bin")
$candidates += (Join-Path $apiRoot "obj")
$candidates += (Join-Path $apiRoot "wwwroot\assets_discarded") # não mover 'wwwroot\\assets' real
$candidates += (Join-Path $apiRoot "logs")
$candidates += (Join-Path $frontendRoot "node_modules")
$candidates += (Join-Path $frontendRoot "dist")

foreach ($item in $candidates) {
    if (Test-Path $item) {
        $name = Split-Path -Leaf $item
        $target = Join-Path $dest $name
        Write-Host "Movendo $item -> $target" -ForegroundColor Cyan
        Move-Item -Path $item -Destination $target
    }
}

Write-Host "Organização concluída. Itens arquivados em: $dest" -ForegroundColor Green


