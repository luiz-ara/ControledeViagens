# Controle de Viagens Corporativas

Sistema web multi-tenant para gestão completa de viagens corporativas, prestação de contas, despesas com comprovantes, conta-corrente de reembolsos extras, relatórios gerenciais em PDF/Excel e auditoria detalhada.

**Versão atual:** `1.0.1.1`

---

## Principais Funcionalidades

- **Painel Geral (Dashboard):** Indicadores consolidados (total de viagens, gastos acumulados, média por viagem e gastos do mês) e 4 gráficos interativos (Gastos Mensais, Status das Viagens, Gastos por Tipo de Comprovante e Top 5 Destinos com Maiores Custos) com exportação CSV.
- **Gestão de Viagens e Despesas:**
  - Cadastro e edição de viagens com múltiplos destinos (autocomplete de cidades brasileiras), vínculo de veículo/funcionário, adiantamento (padrão `R$ 0,00`) e observações.
  - Lançamento, edição e exclusão de gastos com data, descrição, valor, tipo de documento, anexo de comprovante e ordenação por data.
  - Fluxo opcional de aprovação de viagens (configurável nas Configurações Gerais) com notificação por e-mail SMTP para gestores e painel de aprovações pendentes.
- **Conta-Corrente de Reembolsos Extras:** Controle dedicado para valores que a empresa deve reembolsar ao colaborador (avulsos ou vinculados a uma viagem), card clicável **A Reembolsar**, modal de gerenciamento e separação clara nos relatórios.
- **Relatórios PDF e Excel:**
  - Prestação de contas individual, em lote e relatório consolidado filtrado.
  - Suporte à seleção específica de viagens marcadas via checkboxes na tabela.
  - Inclusão opcional de imagens/comprovantes anexados no PDF, ordenação cronológica dos gastos e geração de relatórios por destino e por veículo.
- **Administração, Multi-Tenant e Segurança:**
  - Controle de acesso granular por papéis e permissões (**RBAC**) + isolamento multi-tenant (`TenantId`) + gerenciamento de licenças por empresa/usuário.
  - Trilha de auditoria (`AuditLogs`) com comparação visual (*diff* antes/depois) e exportação XLSX/CSV/PDF.
  - Autenticação JWT com Refresh Token rotativo, hash BCrypt, rate limiting, proteção anti-IDOR, validação de uploads e redação automática de campos sensíveis na auditoria.
- **UI/UX Moderna e Responsiva:** Suporte a tema escuro e claro, layout adaptativo para desktop, tablet e celular, personalização visual por empresa (logo, banner e cores) e manual integrado do usuário (`/manual` e `/novidades`).

---

## Tecnologias Utilizadas

### Backend (`backend_csharp/ControleViagensAPI`)
- **ASP.NET Core 9.0** (Web API REST, `net9.0`, `win-x64`)
- **Entity Framework Core 9.0** + **Pomelo.EntityFrameworkCore.MySql 9.0.0** (MySQL 8.0+)
- **JWT Bearer (`Microsoft.AspNetCore.Authentication.JwtBearer 9.0.0`)** & **System.IdentityModel.Tokens.Jwt 8.2.1**
- **BCrypt.Net-Next 4.0.3** (hash de senhas)
- **QuestPDF 2025.1.0** (geração de relatórios PDF)
- **ClosedXML 0.104.2** (geração de planilhas Excel `.xlsx`)
- **Swashbuckle.AspNetCore 7.0.0** (Swagger/OpenAPI em desenvolvimento)

### Frontend (`frontend`)
- **React 19.1** + **TypeScript 5.8**
- **Vite 7.1** (build e servidor de desenvolvimento)
- **React Router DOM 7.8** (roteamento protegido por permissões)
- **Chart.js 4.5** + **react-chartjs-2 5.3** (visualização de dados)
- **Axios 1.11** (cliente HTTP com interceptors de refresh token)
- **React Icons 5.5** (`lucide-react` / FontAwesome icons)
- **CSS modular por componente + tema dark/light customizado**

---

## Estrutura do Repositório

```text
ControleViagens/
├── backend_csharp/
│   └── ControleViagensAPI/
│       ├── Attributes/              # Atributos RBAC ([RequirePermission])
│       ├── Controllers/             # Endpoints REST (Auth, Travels, Reimbursements, Reports, Users, Audit, Config, etc.)
│       ├── Data/                    # ApplicationDbContext e configurações EF Core
│       ├── Middleware/              # AuthMiddleware, TenantValidation, ExceptionHandling
│       ├── Migrations/              # Migrations EF Core para MySQL
│       ├── Models/                  # Entidades de domínio e DTOs
│       ├── Services/                # TokenService, AuthService, EmailService, AuditQueue, Excel/Spreadsheet
│       ├── appsettings.example.json # Modelo sanitizado de configuração
│       └── Program.cs               # Pipeline HTTP, DI, Rate Limiting, Security Headers e startup
├── frontend/
│   ├── src/
│   │   ├── components/              # Telas (Dashboard, TravelForm, LoginSimple, AuditLogs, Config, etc.)
│   │   │   └── layout/              # Shell, Sidebar, PageHeader, NotificationsDropdown, KpiGrid
│   │   ├── contexts/                # Contexto de tema
│   │   ├── hooks/                   # Hooks auxiliares
│   │   ├── styles/                  # Temas globais (modern-theme.css, dark-theme.css)
│   │   └── utils/                   # Permissões, exportação CSV e tema
│   └── package.json
├── docs/                            # Documentação auxiliar do projeto
├── migrations_manual/               # Scripts SQL manuais de referência
├── Scripts/                         # Scripts auxiliares de implantação
├── diario.md                        # Histórico contínuo de entregas e manutenções
└── ControleViagens.sln
```

---

## Pré-requisitos

- **.NET SDK 9.0**
- **Node.js 20+** e **npm**
- **MySQL 8.0+** (ou compatível)

---

## Configuração e Execução Local

### 1. Configurar o Backend

1. Copie `backend_csharp/ControleViagensAPI/appsettings.example.json` para `appsettings.json` (e `appsettings.Development.json` / `appsettings.Production.json` conforme o ambiente).
2. Preencha no arquivo copiado:
   - `ConnectionStrings:DefaultConnection` com host, banco, usuário e senha do MySQL.
   - `JwtSettings:Secret` com uma chave aleatória forte (recomendado 64 bytes em Base64).
   - `App:PublicBaseUrl` e configurações `Email` (opcional para recuperação de senha e alertas).
3. Para inicialização automatizada do administrador em banco vazio via variável de ambiente (opcional):
   - Defina `INITIAL_ADMIN_PASSWORD` antes de iniciar a API.
4. Execute a API:

```powershell
cd backend_csharp/ControleViagensAPI
dotnet restore
dotnet ef database update
dotnet run
```

### 2. Configurar e Executar o Frontend

1. Crie `frontend/.env` apontando para a URL da API local (ex.: `VITE_API_URL=http://localhost:5100`).
2. Instale as dependências e inicie o servidor de desenvolvimento:

```powershell
cd frontend
npm install
npm run dev
```

---

## Build para Produção (IIS / Unificado)

O frontend pode ser compilado diretamente para a pasta `wwwroot` do backend para hospedagem única no IIS ou Kestrel:

```powershell
# 1. Compilar frontend e espelhar para wwwroot (preservando uploads/)
cd frontend
npm run build:deploy

# 2. Publicar API .NET em modo Release
cd ..\backend_csharp\ControleViagensAPI
dotnet publish ControleViagensAPI.csproj -c Release -o "C:\publish\ControleViagens"
```

> **Boas práticas de deploy:** Em atualizações de produção, mantenha `appsettings.json`, `appsettings.Production.json`, `web.config` e `wwwroot/uploads/` preservados no servidor de destino.

---

## Segurança

- Arquivos sensíveis (`appsettings*.json`, `.env*`, `web.config*`, chaves, backups `.sql` e anexos `uploads/`) estão ignorados pelo `.gitignore` e nunca devem ser versionados.
- Em produção, o Swagger permanece desabilitado e os logs de auditoria redigem automaticamente propriedades sensíveis.

---

## Autor

Desenvolvido por **Luiz Eduardo Ramalho Araujo**.
