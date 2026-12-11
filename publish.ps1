#
# Controle de Viagens: compila o frontend (React) e publica a API ASP.NET Core.
# Saida padrao: C:\deploy (pode sobrescrever com -OutputPath).
#
# Uso (na raiz do projeto):
#   .\publish.ps1
#   .\publish.ps1 -OutputPath "D:\Outro\ControleViagens"
#
# Nota: avisos do Node/npm no stderr disparam erro no PowerShell 7+; este script
# executa npm via cmd.exe para evitar isso. A primeira vez em C:\deploy pode
# exigir executar o PowerShell como administrador.
#
# Requisitos: Node.js/npm, .NET 9 SDK no PATH.
#
param(
  [string]$OutputPath = "",
  [switch]$SkipFrontend,
  [switch]$SkipBackend
)

$ErrorActionPreference = "Stop"
if ($PSScriptRoot) {
  $Root = $PSScriptRoot
} else {
  $Root = Split-Path -Parent $MyInvocation.MyCommand.Path
  if (-not $Root) { $Root = (Get-Location).Path }
}

if (-not $OutputPath) {
  $OutputPath = "C:\deploy"
}

Write-Host "=== Controle de Viagens - publicacao ===" -ForegroundColor Cyan
Write-Host "Raiz: $Root"
Write-Host "Saida: $OutputPath"

# npm/node escrevem avisos (ex.: Vite chunk size) no stderr com ANSI; no PS 7+
# isso vira erro nativo. Rodar via cmd evita NativeCommandError.
function Invoke-NpmCmd {
  param([Parameter(Mandatory = $true)][string]$NpmArguments)
  $prevCi = $env:CI
  $prevNoColor = $env:NO_COLOR
  $env:CI = "true"
  $env:NO_COLOR = "1"
  try {
    $cmdLine = "npm $NpmArguments"
    $outLog = Join-Path ([IO.Path]::GetTempPath()) ("cv-npm-out-{0}.txt" -f [Guid]::NewGuid().ToString("N"))
    $errLog = Join-Path ([IO.Path]::GetTempPath()) ("cv-npm-err-{0}.txt" -f [Guid]::NewGuid().ToString("N"))
    $cwd = (Get-Location).Path
    $p = Start-Process -FilePath "cmd.exe" -ArgumentList "/c", $cmdLine -WorkingDirectory $cwd `
      -Wait -PassThru -NoNewWindow `
      -RedirectStandardOutput $outLog `
      -RedirectStandardError $errLog
    if (Test-Path $outLog) {
      Get-Content -Path $outLog -Encoding UTF8 | ForEach-Object { Write-Host $_ }
      Remove-Item -Path $outLog -Force -ErrorAction SilentlyContinue
    }
    if (Test-Path $errLog) {
      $errText = Get-Content -Path $errLog -Raw -Encoding UTF8
      if ($errText -and $errText.Trim().Length -gt 0) {
        Write-Host $errText.TrimEnd() -ForegroundColor Yellow
      }
      Remove-Item -Path $errLog -Force -ErrorAction SilentlyContinue
    }
    return [int]$p.ExitCode
  }
  finally {
    if ($null -ne $prevCi) { $env:CI = $prevCi } else { Remove-Item Env:\CI -ErrorAction SilentlyContinue }
    if ($null -ne $prevNoColor) { $env:NO_COLOR = $prevNoColor } else { Remove-Item Env:\NO_COLOR -ErrorAction SilentlyContinue }
  }
}

if (-not $SkipFrontend) {
  Write-Host "`n[1/2] Frontend (npm run build:deploy via cmd)..." -ForegroundColor Cyan
  Push-Location (Join-Path $Root "frontend")
  try {
    if (-not (Test-Path "node_modules")) {
      Write-Host "node_modules ausente - executando npm install..." -ForegroundColor Yellow
      $ec = Invoke-NpmCmd "install"
      if ($ec -ne 0) { throw "npm install falhou (codigo $ec)" }
    }
    $ec = Invoke-NpmCmd "run build:deploy"
    if ($ec -ne 0) { throw "npm run build:deploy falhou (codigo $ec)" }
  }
  finally {
    Pop-Location
  }
  # Remove bundles antigos (hash antigo) que ficam em wwwroot e fazem o IIS servir UI velha
  $wwwAssets = Join-Path $Root "backend_csharp\ControleViagensAPI\wwwroot\assets"
  if (Test-Path $wwwAssets) {
    $indexHtml = Join-Path $Root "backend_csharp\ControleViagensAPI\wwwroot\index.html"
    $keepJs = $null
    $keepCss = $null
    if (Test-Path $indexHtml) {
      $html = Get-Content $indexHtml -Raw
      if ($html -match 'assets/(index-[^"]+\.js)') { $keepJs = $Matches[1] }
      if ($html -match 'assets/(index-[^"]+\.css)') { $keepCss = $Matches[1] }
    }
    Get-ChildItem $wwwAssets -File | ForEach-Object {
      $n = $_.Name
      if ($n -like 'index-*.js' -and $keepJs -and $n -ne $keepJs) { Remove-Item $_.FullName -Force }
      if ($n -like 'index-*.css' -and $keepCss -and $n -ne $keepCss) { Remove-Item $_.FullName -Force }
    }
  }
  Write-Host "Frontend gerado e copiado para ControleViagensAPI\wwwroot" -ForegroundColor Green
}
else {
  Write-Host "`n[1/2] Frontend ignorado (-SkipFrontend)." -ForegroundColor Yellow
}

if (-not $SkipBackend) {
  Write-Host "`n[2/2] API (dotnet publish Release)..." -ForegroundColor Cyan
  $proj = Join-Path $Root "backend_csharp\ControleViagensAPI\ControleViagensAPI.csproj"
  if (-not (Test-Path $proj)) { throw "Projeto nao encontrado: $proj" }

  if (Test-Path $OutputPath) {
    Write-Host "Limpando pasta de saida..." -ForegroundColor DarkGray
    Remove-Item -Path $OutputPath -Recurse -Force
  }
  New-Item -ItemType Directory -Path $OutputPath -Force | Out-Null

  dotnet publish $proj -c Release -o $OutputPath
  if ($LASTEXITCODE -ne 0) { throw "dotnet publish falhou (codigo $LASTEXITCODE)" }
  Write-Host "API publicada." -ForegroundColor Green
}
else {
  Write-Host "`n[2/2] API ignorada (-SkipBackend)." -ForegroundColor Yellow
}

Write-Host "`nConcluido. Pasta de deploy:" -ForegroundColor Cyan
Write-Host "  $OutputPath"

$deployIndex = Join-Path $OutputPath "wwwroot\index.html"
if (Test-Path $deployIndex) {
  $html = Get-Content $deployIndex -Raw
  Write-Host "`nFrontend neste build (confira no servidor apos copiar):" -ForegroundColor Green
  if ($html -match 'assets/(index-[^"]+\.js)') { Write-Host "  JS:  $($Matches[1])" }
  if ($html -match 'assets/(index-[^"]+\.css)') { Write-Host "  CSS: $($Matches[1])" }
}

Write-Host "`n=== IMPORTANTE: layout novo = pasta wwwroot ===" -ForegroundColor Yellow
Write-Host "Se copiar so a DLL/exe, a tela volta ao visual antigo." -ForegroundColor Yellow
Write-Host "No IIS, substitua OBRIGATORIAMENTE:" -ForegroundColor White
Write-Host "  - wwwroot\index.html"
Write-Host "  - wwwroot\assets\  (todos os arquivos; apague index-*.js/css antigos no servidor)"
Write-Host "  - ControleViagensAPI.dll / .exe (e demais DLLs do publish)"
Write-Host "Mantenha no servidor (nao sobrescreva):" -ForegroundColor DarkYellow
Write-Host "  - appsettings.Production.json"
Write-Host "  - web.config (se ja estiver ajustado)"
Write-Host "  - wwwroot\uploads\"
Write-Host "Depois: recicle o Application Pool e Ctrl+F5 no navegador." -ForegroundColor DarkYellow
