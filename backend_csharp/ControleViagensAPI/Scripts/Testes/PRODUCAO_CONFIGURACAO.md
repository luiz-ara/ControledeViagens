# Configuração de Produção - ControleViagens

## ⚠️ **IMPORTANTE: Configurações para Servidor de Produção**

### 📋 **Arquivo: `appsettings.Production.json`**

```json
{
  "Logging": {
    "LogLevel": {
      "Default": "Information",
      "Microsoft.AspNetCore": "Warning",
      "Microsoft.EntityFrameworkCore": "Warning"
    }
  },
  "AllowedHosts": "*",
  "ConnectionStrings": {
    "DefaultConnection": "Server=localhost;Database=controle_viagens;Uid=root;Pwd=SUA_SENHA_AQUI;"
  },
  "JwtSettings": {
    "SecretKey": "SuaChaveSecretaSuperSeguraParaProducao2024!@#",
    "Issuer": "ControleViagensAPI",
    "Audience": "ControleViagensApp",
    "ExpiryMinutes": 60
  },
  "ForceHttps": false,
  "CorsOrigins": [
    "http://srv-web:8080",
    "https://srv-web:8080",
    "http://192.168.1.46:8080",
    "https://192.168.1.46:8080"
  ],
  "FileUpload": {
    "MaxSizeBytes": 10485760,
    "AllowedExtensions": [".jpg", ".jpeg", ".png", ".pdf", ".doc", ".docx"],
    "UploadPath": "uploads"
  },
  "AuditRetention": {
    "DaysToKeep": 90,
    "CleanupIntervalHours": 24
  }
}
```

## 🔧 **Configurações Importantes:**

### 1. **ConnectionStrings**
- ✅ **Use o IP/localhost do SERVIDOR de produção**
- ❌ **NÃO use o IP do seu computador de desenvolvimento**
- ✅ **Altere `SUA_SENHA_AQUI` para a senha real do MySQL**

### 2. **CorsOrigins**
- ✅ **Use a URL do servidor de produção** (`srv-web:8080` ou IP)
- ❌ **NÃO use `localhost:5100` (desenvolvimento)**

### 3. **JwtSettings**
- ✅ **Use uma chave secreta FORTE e ÚNICA para produção**
- ❌ **NÃO reutilize a chave de desenvolvimento**

### 4. **ForceHttps**
- ✅ **Configure `true` se usar HTTPS**
- ✅ **Configure `false` se usar apenas HTTP**

## 📋 **Checklist Antes de Deploy:**

- [ ] ConnectionString aponta para o banco de PRODUÇÃO
- [ ] CorsOrigins tem URLs do servidor de produção
- [ ] Senha do banco está configurada
- [ ] Chave JWT é forte e única
- [ ] UploadPath existe no servidor
- [ ] Logs estão configurados corretamente

## 🚨 **LEMBRETE:**

NUNCA sobrescreva o `appsettings.Production.json` após o primeiro deploy!

Se precisar atualizar configurações:
1. Edite o arquivo existente
2. Reinicie a aplicação
3. NÃO faça deploy que possa sobrescrever este arquivo
