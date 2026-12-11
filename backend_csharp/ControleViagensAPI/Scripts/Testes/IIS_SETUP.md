# Guia: Configurando IIS para .NET Core API

## 🚨 **PROBLEMA COM IIS Default Web Site:**

### **Erro típico:**
- Página em branco
- Arquivos JS/CSS retornando 503 ou erro de corrupção
- Conteúdo sendo servido como HTML
- Erro: `NS_ERROR_CORRUPTED_CONTENT`

### **Causa:**
- IIS Default Web Site não está configurado para .NET Core
- Falta de middleware correto para arquivos estáticos
- Problema no `web.config`

## ✅ **SOLUÇÃO: Criar Site Dedicado**

### **1. Criar Site Dedicado no IIS:**

```powershell
# Script para criar site dedicado corretamente
Import-Module WebAdministration

$siteName = "ControleViagens"
$appPoolName = "ControleViagensAppPool"
$physicalPath = "C:\inetpub\wwwroot\ControleViagens"
$port = 8080

# 1. Criar Application Pool
Write-Host "Criando Application Pool..." -ForegroundColor Cyan
if (Test-Path "IIS:\AppPools\$appPoolName") {
    Remove-WebAppPool -Name $appPoolName
}
New-WebAppPool -Name $appPoolName
Set-ItemProperty -Path "IIS:\AppPools\$appPoolName" -Name processModel.identityType -Value ApplicationPoolIdentity
Set-ItemProperty -Path "IIS:\AppPools\$appPoolName" -Name managedRuntimeVersion -Value ""
Set-ItemProperty -Path "IIS:\AppPools\$appPoolName" -Name enable32BitAppOnWin64 -Value $false

# 2. Criar Site
Write-Host "Criando Site..." -ForegroundColor Cyan
if (Test-Path "IIS:\Sites\$siteName") {
    Remove-Website -Name $siteName
}
New-Website -Name $siteName -Port $port -PhysicalPath $physicalPath -ApplicationPool $appPoolName

# 3. Configurar Bindings
Write-Host "Configurando Bindings..." -ForegroundColor Cyan
Get-WebBinding -Name $siteName | Remove-WebBinding
New-WebBinding -Name $siteName -Protocol http -Port $port -IPAddress "*"

Write-Host "Site criado com sucesso!" -ForegroundColor Green
Write-Host "Acesse: http://srv-web:$port" -ForegroundColor Cyan
```

### **2. Configurar web.config Corretamente:**

```xml
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <system.webServer>
    <handlers>
      <add name="aspNetCore" path="*" verb="*" modules="AspNetCoreModuleV2" resourceType="Unspecified" />
    </handlers>
    <aspNetCore processPath=".\ControleViagensAPI.exe" arguments="" stdoutLogEnabled="true" stdoutLogFile=".\logs\stdout" hostingModel="outofprocess" startupTimeLimit="3600" shutdownTimeLimit="600">
      <environmentVariables>
        <environmentVariable name="ASPNETCORE_ENVIRONMENT" value="Production" />
        <environmentVariable name="ASPNETCORE_URLS" value="http://localhost:8080" />
      </environmentVariables>
    </aspNetCore>
    <defaultDocument>
      <files>
        <add value="index.html" />
      </files>
    </defaultDocument>
    <staticContent>
      <mimeMap fileExtension=".json" mimeType="application/json" />
      <mimeMap fileExtension=".woff" mimeType="application/font-woff" />
      <mimeMap fileExtension=".woff2" mimeType="application/font-woff2" />
    </staticContent>
  </system.webServer>
</configuration>
```

## 🔧 **Verificações Importantes:**

### **1. Verificar Application Pool:**
```powershell
Get-IISAppPool -Name "ControleViagensAppPool"
```

### **2. Verificar Site:**
```powershell
Get-Website -Name "ControleViagens"
```

### **3. Verificar Permissões:**
```powershell
# Conceder permissões ao IIS_IUSRS
icacls "C:\inetpub\wwwroot\ControleViagens" /grant "IIS_IUSRS:(OI)(CI)F" /T
```

### **4. Verificar Módulos IIS:**
```powershell
# Verificar se o módulo ASP.NET Core está instalado
Get-WindowsFeature -Name IIS-ASPNETCoreModuleV2
```

## 📋 **Checklist Completo:**

- [ ] Application Pool criado com .NET CLR Version = "No Managed Code"
- [ ] Application Pool com Enable 32-Bit Applications = False
- [ ] Application Pool com Identity = ApplicationPoolIdentity
- [ ] Site criado apontando para a pasta correta
- [ ] Binding configurado (http, porta 8080)
- [ ] web.config presente e correto
- [ ] Permissões configuradas na pasta
- [ ] Módulo ASP.NET Core instalado
- [ ] Arquivos wwwroot presentes

## 🚀 **Comandos Úteis:**

```powershell
# Reiniciar IIS
iisreset

# Reiniciar Application Pool
Restart-WebAppPool -Name "ControleViagensAppPool"

# Verificar status
Get-WebAppPoolState -Name "ControleViagensAppPool"
Get-Website | Format-Table Name, State, PhysicalPath

# Ver logs
Get-Content "C:\inetpub\wwwroot\ControleViagens\logs\stdout_*.log" -Tail 50
```
