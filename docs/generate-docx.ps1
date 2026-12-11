param(
    [string]$OutputPath = "C:\Temp\Guia-Deploy-ControleViagens.docx"
)

function Ensure-ParentDirectory {
    param([string]$Path)
    $dir = Split-Path -Parent $Path
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
}

$content = @'
Guia de Migração e Deploy - Controle de Viagens

Versões necessárias e links oficiais
- .NET 9 (Runtime/SDK) e Hosting Bundle (ANCM v2): https://dotnet.microsoft.com/download/dotnet/9.0
- ASP.NET Core Hosting Bundle (no link acima, seção Hosting Bundle)
- IIS (Windows Features): https://learn.microsoft.com/iis/install/installing-iis-7/installing-iis-on-windows-vista-and-windows-7
- MySQL Server 8.0+: https://dev.mysql.com/downloads/mysql/
- MySQL Workbench (opcional): https://dev.mysql.com/downloads/workbench/

Bibliotecas usadas (back-end)
- Pomelo.EntityFrameworkCore.MySql 9.0.0
- QuestPDF 2025.1.0
- System.IdentityModel.Tokens.Jwt 8.2.1
- Swashbuckle.AspNetCore 7.0.0
- BCrypt.Net-Next 4.0.3

Observações
- TargetFramework: net9.0
- Módulo IIS: AspNetCoreModuleV2 (instalado com o Hosting Bundle)
- Publicação: out-of-process (processPath= .\ControleViagensAPI.exe)

1) Migração para Outro Servidor (IIS + .NET + MySQL)

1.1 Preparar novo servidor
- Instalar IIS e Console de Gerenciamento.
- Instalar ASP.NET Core Hosting Bundle (mesma versão do .NET usada).
- Instalar .NET Runtime/SDK conforme necessidade.

Comandos (PowerShell - Admin):
Enable-WindowsOptionalFeature -Online -FeatureName IIS-WebServerRole -All
Enable-WindowsOptionalFeature -Online -FeatureName IIS-ManagementConsole

1.2 Provisionar IIS
- Criar pastas: C:\inetpub\wwwroot\ControleViagens e ...\logs
- No IIS: criar o Site ControleViagens apontando para a pasta acima.
- Bindings: http, porta (ex.: 8080), IP All Unassigned.
- Application Pool: No Managed Code, Integrated, Identity = ApplicationPoolIdentity.

1.3 Publicar a aplicação
dotnet publish backend_csharp/ControleViagensAPI/ControleViagensAPI.csproj -c Release -o "C:\publish\ControleViagens"

1.4 Configurar appsettings (Produção)
- Ajustar appsettings.Production.json (ConnectionStrings e URLs externas, se houver).
- Opcional: usar variáveis de ambiente no IIS em vez de credenciais no arquivo.

1.5 Copiar para o novo servidor
robocopy C:\publish\ControleViagens \\SERVIDOR\C$\inetpub\wwwroot\ControleViagens /MIR

1.6 web.config (out-of-process)
- Usar AspNetCoreModuleV2, processPath=.\ControleViagensAPI.exe, sem ASPNETCORE_URLS.
- Garantir permissões de leitura/execução para IIS_IUSRS e IIS AppPool\<Pool>.

1.7 Firewall e portas
- Liberar a porta externa (ex.: 8080) no Firewall do Windows.
- Verificar conflitos com: netstat -ano | findstr :8080

1.8 Subir e validar
iisreset
- Acessar: http://SERVIDOR:PORTA/swagger
- Logs: C:\inetpub\wwwroot\ControleViagens\logs\stdout_*.log

2) Atualização/Correção em Produção (Deploy Seguro)

2.1 Preparar nova versão
dotnet build backend_csharp/ControleViagensAPI/ControleViagensAPI.csproj -c Release
dotnet publish backend_csharp/ControleViagensAPI/ControleViagensAPI.csproj -c Release -o "C:\publish\ControleViagens"

2.2 Backup rápido da versão atual
$src = "C:\inetpub\wwwroot\ControleViagens"
$dst = "C:\backup\ControleViagens_$(Get-Date -Format yyyyMMdd_HHmm)"
robocopy $src $dst /MIR

2.3 App offline
- Criar app_offline.htm em C:\inetpub\wwwroot\ControleViagens e aguardar 3–5s.

2.4 Copiar nova versão
robocopy C:\publish\ControleViagens C:\inetpub\wwwroot\ControleViagens /MIR

2.5 Remover app_offline e reciclar
Remove-Item C:\inetpub\wwwroot\ControleViagens\app_offline.htm -ErrorAction SilentlyContinue
iisreset

2.6 Validação e Rollback
- Validar: http://SERVIDOR:PORTA/swagger e endpoints críticos.
- Rollback (se necessário): robocopy C:\backup\<carimbo> C:\inetpub\wwwroot\ControleViagens /MIR e iisreset.

3) Boas Práticas
- Não fixar portas no Program.cs quando em IIS; deixar o ANCM definir.
- Em desenvolvimento, passar a porta via --urls.
- Se a raiz retornar 400, testar /swagger.
- Erros 502.5: verificar permissões e pasta logs.
- Erros 500.19/500.21: Hosting Bundle e módulos do IIS.
'@

try {
    Ensure-ParentDirectory -Path $OutputPath
    # Tenta usar o Word via COM abrindo um TXT Unicode (UTF-16) para preservar acentos
    $tempTxt = [System.IO.Path]::ChangeExtension($OutputPath, ".txt")
    Set-Content -Path $tempTxt -Value $content -Encoding Unicode
    $word = New-Object -ComObject Word.Application
    $word.Visible = $false
    $doc = $word.Documents.Open($tempTxt)
    $wdFormatDocumentDefault = 16
    $doc.SaveAs([ref]$OutputPath, [ref]$wdFormatDocumentDefault)
    $doc.Close()
    $word.Quit()
    Remove-Item -Path $tempTxt -Force -ErrorAction SilentlyContinue
    Write-Host "DOCX gerado em: $OutputPath" -ForegroundColor Green
}
catch {
    Write-Warning "Falha ao usar o Word COM. Vou gerar um .rtf como alternativa."
    $rtfPath = [System.IO.Path]::ChangeExtension($OutputPath, ".rtf")
    Set-Content -Path $rtfPath -Value $content -Encoding Unicode
    Write-Host "Arquivo alternativo gerado: $rtfPath" -ForegroundColor Yellow
}


