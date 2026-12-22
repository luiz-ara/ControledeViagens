# Diário de Desenvolvimento — Controle de Viagens Corporativas

## 2026-12-10 — Entregas, Correções e Deploy em Produção (IIS `srv-web`)

### 1. Modal "Editar Viagem" e "Nova Viagem" — Correções e Ordenação
- **Bug corrigido (isolamento de formulários):** Separado `#travel-form-edit` (dados principais da viagem) de `#expense-add-form` (lançamento de gastos) em `frontend/src/components/TravelForm.tsx`. Agora editar apenas **Observações** ou qualquer campo principal e clicar em **Atualizar viagem** não dispara validação dos campos de gasto; a validação de gasto ocorre exclusivamente ao clicar em **Adicionar Gasto**.
- **Fix campo Adiantamento:** Valor default alterado para `0` (`R$ 0,00`) na criação e edição, removendo o atributo `required` que bloqueava salvar viagens com adiantamento zerado ou limpo. Corrigido também o envio numérico de `advanceAmount` e preservação de `vehicleId` nas operações de adicionar/remover gastos e anexos.
- **Feature ordenação por Data:** Adicionada ordenação clicável (crescente/decrescente) na coluna **Data** da tabela **Gastos Adicionados** (desktop e mobile) em `TravelForm.tsx` e `TravelForm.css`, preservando o índice original (`originalIndex`) para edição, exclusão e anexos.
- **Ordenação em relatórios PDF/Excel:** `ReportsController.cs` atualizado (`SortExpensesByDate`) para ordenar despesas por data em `pdf/{id}`, `pdf/bulk`, `excel/{id}`, `excel/travels` e `travels`, respeitando o parâmetro `expenseSort` (`asc`/`desc`).

### 2. Conta-Corrente de Reembolsos Extras do Funcionário (Opção B + Caso 3)
- **Modelo e Banco de Dados:**
  - Criada entidade `EmployeeReimbursement` (`Models/EmployeeReimbursement.cs`) herdando `BaseEntity` (multi-tenant automático), com `EmployeeId` (FK `Cascade`), `TravelId` opcional (FK `SetNull`), `Date`, `Amount DECIMAL(10,2)`, `Description VARCHAR(500)` e `Status` (`pending` | `paid`).
  - Registrada no `ApplicationDbContext.cs` com índices (`TenantId`, `EmployeeId`, `TravelId`, `Date`, `Status`).
  - Gerada migration EF Core `Migrations/20261210201053_AddEmployeeReimbursements.cs`.
  - Adicionada garantia idempotente (`CREATE TABLE IF NOT EXISTS EmployeeReimbursements`) no `Program.cs` após `MigrateAsync()` em `try/catch` devido ao banco legado de produção não conter `20260623205502_InitialCreate` em `__EFMigrationsHistory`.
- **API Backend:**
  - Criado `Controllers/ReimbursementsController.cs` (`/api/reimbursements`: `GET`, `POST`, `PUT`, `PATCH /{id}/status`, `DELETE`) com controle de escopo por usuário/permissões e auditoria (`AuditLogs`).
  - Atualizado `Controllers/TravelsController.cs` (`GET /api/travels`) para retornar `totalReimbursementsSum` (reembolsos `pending` no escopo do filtro) e `ReimbursementsTotal` por viagem.
- **Frontend UI/UX (`TravelForm.tsx`, `TravelForm.css`, `config.ts`):**
  - Adicionado endpoint `API_ENDPOINTS.reimbursements`.
  - Grid KPI da página de viagens ampliado para 5 colunas com o 5º card clicável **`A Reembolsar`** exibindo diretamente os lançamentos pendentes (`totalReimbursementsSum`, sem ser anulado por saldos positivos de viagens anteriores).
  - Botão **Reembolsos** no cabeçalho e modal **Reembolsos Extras (Conta-Corrente)** para lançar reembolsos avulsos ou vinculados a viagem, filtrar por status, quitar/reabrir e excluir.
  - Bloco inline **Reembolsos Extras Vinculados** dentro do modal **Editar Viagem**, exibindo `Devolvido/Recebido` (`Gastos - Adiantamento`, sem duplicar) e `A Reembolsar (lançado em aberto)` separado.
- **Relatórios PDF e Excel (`ReportsController.cs`):**
  - Bloco destacado **`A Reembolsar (Lançado)`** e tabela detalhada de reembolsos pendentes nos relatórios consolidado PDF/Excel e prestação individual/lote.
  - Ajustada largura da coluna `Início` no PDF consolidado (`1.65f`) para evitar quebra de linha em datas (`dd/MM/yyyy`).

### 3. Relatórios Respeitando Viagens Marcadas na Tabela
- **Frontend (`TravelForm.tsx`):** `buildReportFilterParams()` envia `travelIds` quando há viagens marcadas nos checkboxes (`selectedForReport`), e o modal **Relatórios** informa a quantidade marcada.
- **Backend (`ReportsController.cs`):** `BuildTravelsQueryAsync` e `GetFilteredPendingReimbursementsAsync` aceitam `travelIds` nos endpoints `pdf/travels`, `excel/travels`, `expenses-by-destination` e `expenses-by-vehicle`, restringindo a saída exclusivamente às viagens marcadas e seus reembolsos vinculados.

### 4. Status de Produção (IIS `srv-web`)
- **Último deploy:** 2026-12-10 ~17:41 (`\\srv-web\c$\inetpub\wwwroot\ControleViagenSite`)
- **Validação:** `http://srv-web/ControleViagens/` retornando `HTTP 200`, rota `/api/reimbursements` ativa (`HTTP 401` sem token), tabela `EmployeeReimbursements` verificada e criada no MySQL de produção (`stdout_20261210201948_7688.log`), arquivos `appsettings*.json`, `web.config` e `wwwroot\uploads` preservados.

---

### 5. Auditoria de Segurança (Pente Fino — 2026-12-10 ~17:50)

#### Achados Críticos (Ação Imediata)
1. **Vazamento de `RefreshToken`, `PasswordResetToken` e hash de senha em `AuditLogs`:** `AuditSaveChangesInterceptor.cs` serializa todas as propriedades de entidades `BaseEntity` (`User`, `RefreshToken`) sem redigir campos sensíveis, gravando tokens ativos em `AuditLogs.ChangesJson`. Somado à ausência de `[RequirePermission("audit:read")]` em `AuditController.cs`, qualquer usuário autenticado pode listar/exportar esses tokens.
2. **Vazamento de `SmtpPassword` sem autenticação (`GET /api/config`):** `ConfigController.cs` possui `[AllowAnonymous]` na classe e retorna a entidade `Configuration` completa (confirmado `HTTP 200` com campo `smtpPassword` em produção).
3. **Path Traversal sem autenticação (`GET /api/config/uploads/{**path}` e `GET /api/travels/expenses/public/{fileName}`):** Ambos aceitam caminho/nome de arquivo sem validação de `Path.GetFullPath` contido na pasta `uploads`, permitindo leitura arbitrária de arquivos do servidor (ex.: `appsettings*.json`, `web.config`).
4. **Endpoints administrativos públicos sem `[Authorize]` (`AdminController.cs`):** Toda a rota `/api/admin/*` está pública (confirmado `HTTP 200` em produção), incluindo criação de usuário com senha `"123456"` (`POST /api/admin/create-restricted-employee`) e leitura de viagens/permissões.
5. **Reset automático de senha hardcoded no startup (`Program.cs:358-389`):** Em toda inicialização/reciclagem do IIS, a senha do usuário `luiz` é sobrescrita para `"admin123"` e o usuário `admin` é garantido com `"admin123"`.
6. **Chave JWT fraca/padrão em `appsettings.json`, `appsettings.Production.json` e fallback hardcoded:** Segredo JWT de 40-45 chars com padrão fraco/previsível + fallback `"defaultsecretkey123456789012345678901234"` em `Program.cs:147`, `AuthService.cs:155` e `TokenService.cs:45`.

#### Achados Altos
7. **Endpoints de debug expostos em produção (`TravelsController.cs`, `ReportsController.cs`):** `debug-all-travels`, `test-simple`, `test-frontend-format`, `test-normal-endpoint`, `check-user-permissions/{userId}`, `expenses/debug/{fileName}`, `expenses/test`, `expenses/public/{fileName}` e `reports/pdf-test/{id}` ignoram RBAC/isolamento ou expõem caminhos físicos e `stackTrace`.
8. **Falta de `[RequirePermission]` e proteção IDOR em múltiplos controllers:**
   - `AuditController.cs`: sem `[RequirePermission("audit:read")]` / `audit:export`.
   - `LicensesController.cs` e `UserLicensesController.cs`: qualquer usuário autenticado pode criar/renovar/desativar licenças (`[Authorize]` sem permissão).
   - `UsersController.cs` (`upload-logo`) e `UsersController.Settings.cs` (`GET/PUT {id}/settings`, uploads): qualquer usuário autenticado pode ler/alterar configurações e arquivos de qualquer outro `id` (IDOR).
   - `ReportsController.cs` (`pdf/{id}`, `excel/{id}`, `pdf/bulk`) e `TravelsController.cs` (`GetTravel`, `UpdateTravel`, `DeleteTravel`, `UploadExpenseAttachment`): não validam se a viagem pertence ao próprio funcionário quando o usuário tem apenas `travels:read_own` (IDOR).
   - `TravelsController.cs` (`UploadExpenseAttachment`) e `ConfigController.cs` (`UploadLogo`) e `UsersController.Settings.cs`: não validam extensão/MIME/tamanho no servidor (permite upload arbitrário).
9. **Armazenamento de JWT e RefreshToken em `localStorage` (`frontend/src/api.ts`) + HTTP sem TLS (`srv-web`):** `accessToken` e `refreshToken` são retornados no JSON e salvos em `localStorage` (expostos em caso de XSS), e o site em produção roda em HTTP puro com cookies `Secure=true` (que não são enviados sobre HTTP).
10. **Token de reset de senha fraco (`AuthController.cs:530`):** Usa `Guid.NewGuid()` (não criptograficamente aleatório) em vez de `RandomNumberGenerator.GetBytes(32)`, e não invalida `RefreshTokens` ao trocar/redefinir senha.

#### Achados Médios / Baixos
11. **Headers de segurança HTTP ausentes em produção:** Sem `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Content-Security-Policy` e `Permissions-Policy`.
12. **Exposição de detalhes internos de exceções (`ExceptionHandlingMiddleware.cs`, `ReportsController.cs:424`, `ConfigController.cs:151`):** Respostas `500` retornam `ex.Message`, `InnerException` e `stackTrace`.
13. **Ausência de Rate Limiting em `/api/auth/login*` e `/api/auth/forgot-password`:** Permite força bruta de senhas/tokens.
14. **Logout não revoga `RefreshToken` no banco (`AuthController.cs:270`):** Apenas limpa cookies; um refresh token previamente copiado continua válido até expirar (7 dias).
15. **Logs excessivos em stdout (`TravelsController.cs`, `AuthMiddleware.cs`):** `Console.WriteLine` imprime listas de permissões e IDs em cada requisição.

#### Pontos Positivos Confirmados
- Senhas hasheadas com **BCrypt** (exceto fallback legado de `luiz@admin.com`).
- **Swagger desabilitado em produção** (`HTTP 404`).
- Consultas via **EF Core parametrizado** (sem SQL Injection por concatenação; `ExecuteSqlRawAsync` apenas em DDL estático no startup).
- Nenhum `dangerouslySetInnerHTML` ou `console.log` de senhas/tokens encontrado no frontend.
- `ClockSkew = TimeSpan.Zero` e rotação de `RefreshToken` no endpoint `/refresh`.

---

### 6. Blindagem Completa de Segurança Aplicada e Validada em Produção (2026-12-10 ~18:05)
- **Auditoria e Redação de Segredos (`AuditSaveChangesInterceptor.cs`, `AuditController.cs`, `Program.cs`):**
  - `RefreshToken` excluído do interceptor de auditoria; propriedades sensíveis (`password`, `token`, `secret`, `apikey`, `credential`) redigidas para `"[REDACTED]"`.
  - Limpeza automática em produção executada no startup (remoção de registros legados de `RefreshTokens` e redação de campos de senha em `AuditLogs`).
  - `[RequirePermission("audit:read")]` e `[RequirePermission("audit:export", "audit:read")]` aplicados em todas as rotas do `AuditController.cs`.
- **Configurações e Uploads (`ConfigController.cs`, `UsersController.cs`, `UsersController.Settings.cs`, `TravelsController.cs`):**
  - `GET /api/config` nunca mais expõe `smtpPassword` (anônimos recebem apenas dados visuais; admins recebem metadados SMTP + booleano `hasSmtpPassword`).
  - Path Traversal corrigido em `GET /api/config/uploads/{**path}` e `GET /api/travels/expenses/download/{fileName}` via `Path.GetFullPath` + validação de prefixo; bloqueado acesso público à subpasta `expenses/`.
  - Validação de extensão permitida e limite de tamanho no servidor em todos os uploads (5 MB logos/banners, 10 MB comprovantes).
- **Remoção de Endpoints de Debug/Backdoor e Proteção IDOR:**
  - `AdminController.cs`: removidos todos os endpoints públicos de debug/criação de usuário; controller protegido com `[Authorize]` + `[RequirePermission("root:access")]`.
  - `TravelsController.cs` e `ReportsController.cs`: removidos 12 endpoints de debug/teste (`debug-all-travels`, `test-simple`, `test-frontend-format`, `test-normal-endpoint`, `expenses/test`, `expenses/public`, `expenses/debug`, `pdf-test`, `debug-permissions`, etc.) e `stackTrace` de respostas `500`.
  - Proteção IDOR adicionada em `TravelsController`, `ReportsController`, `UsersController`/`UsersController.Settings` e `UserLicensesController`; escrita em `LicensesController` e `UserLicensesController` restrita a `root:access`; `PermissionsController` alterado de `[AllowAnonymous]` para `[Authorize]`.
  - `RequirePermissionFilter` e `AuthMiddleware` atualizados para reconhecer todas as permissões de `root:access` sem bloqueio indevido a admins.
- **Autenticação, JWT, Rate Limit, Headers e Senha do `luiz`:**
  - Removido fallback hardcoded de chave JWT e removido reset automático de `luiz`/`admin` para `"admin123"` em `Program.cs`.
  - Segredo JWT rotacionado para chave criptográfica aleatória de 64 bytes (88 chars Base64) nos `appsettings*.json` locais e do IIS (`srv-web`).
  - Senha do usuário `luiz` atualizada com BCrypt diretamente no MySQL de produção (sem hardcode no código-fonte) e revogados `395` refresh tokens antigos.
  - `AuthController.cs`: Rate Limiting (`15 req/min/IP` na policy `"auth"`), `RandomNumberGenerator` (256 bits) no `forgot-password`, `FixedTimeEquals` no reset admin, revogação de `RefreshTokens` em logout/troca/reset de senha, cookies `Secure = Request.IsHttps`, remoção de fallback texto claro.
  - Headers HTTP de segurança ativos no pipeline (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-XSS-Protection`) e `ExceptionHandlingMiddleware` ocultando stack/detalhes em Produção.
- **Validação em Produção (`http://srv-web/ControleViagens/`):**
  - `GET /`: `HTTP 200` com headers de segurança confirmados.
  - `GET /api/config` (anon): `200` sem `smtpPassword`/`smtpHost`; (auth): `200` com `hasSmtpPassword: true` e sem `smtpPassword`.
  - Path Traversal e `uploads/expenses/*`: `404` bloqueado; `/api/admin/health` e `/api/travels/debug-all-travels`: `401`.
  - Login `luiz@admin.com`: senha antiga `401`, nova senha `200` + JWT válido; `/api/audit-logs` e `/api/reimbursements` `200`; log `stdout_20261210210350_7688.log` sem erros.


---

### 7. Modernização UI/UX, Correção da Tela de Login e Responsividade Completa (2026-12-11)
- **Correção do bug "campo dentro do outro" e novo visual do Login (`LoginSimple.tsx`, `LoginSimple.css`, `dark-theme.css`, `App.css`):**
  - Adicionada classe `.login-simple-input` nos 4 inputs dentro de `.login-simple-input-wrap` (`username`, `password`, `new-password`, `confirm-password`) e excluída dos seletores globais `!important` de `dark-theme.css` e `App.css` (incluindo `:-webkit-autofill`).
  - Regras `.login-simple-page .login-simple-input-wrap input.login-simple-input` zeram borda, preenchimento, sombra e fundo internos em qualquer tema/foco/autofill, mantendo um único container com foco uniforme.
  - Painel esquerdo modernizado com destaques reais do sistema (`Despesas & Comprovantes`, `Saldos & Reembolsos`, `Relatórios PDF & Excel`) e título com gradiente; no mobile (`<= 960px`), o card de login é exibido primeiro acima da dobra sem rolagem desnecessária.
- **Modernização do Design System e Shell (`ShellTheme.css`, `ShellGlobal.css`, `AppShell.css`, `PageHeader.css`, `AppPageBody.css`, `KpiGrid.css`, `FormModal.css`):**
  - Refinada paleta dark/light, sombras (`--shell-card-shadow`), cabeçalho sticky com `backdrop-filter: blur(12px)`, sidebar com indicador ativo sutil, drawer mobile com overlay desfocado e topbar mobile compacta (`56px`).
  - `KpiGrid.css` ajustado para `repeat(auto-fit, minmax(200px, 1fr))` com elevação no hover; `FormModal.css` ganhou animação de entrada (`formModalIn`), backdrop blur e layout *bottom-sheet* em telas `<= 640px`.
  - Estilização nativa escura para `.table-card`, `.table-card-header` e `.table-card-row` em `ShellGlobal.css`.
- **Correção Crítica de Tabelas Mobile e Responsividade das Telas (`index.css`, `TravelForm.tsx`, `TravelForm.css`, `Dashboard.css`, `HeaderConfigForm.css`, `AuditLogs.css`, `UserManagement.css`, `VehicleManagement.css`, `RolePermissionManagement.css`):**
  - Adicionada classe `has-mobile-cards` em `TravelForm.tsx` nos containers que possuem cards mobile (`data-table-container` de viagens e `expenses-table-container` de gastos editados), restringindo o `display: none` no `@media (max-width: 768px)` de `index.css` apenas a esses blocos e preservando rolagem horizontal touch (`overflow-x: auto`) nas demais tabelas (Funcionários, Veículos, Usuários, Permissões, Auditoria e Modal de Reembolsos).
  - Barra de filtros convertida em grid fluido (`repeat(auto-fit, minmax(175px, 1fr))`) em `AppPageBody.css`; formulário inline de adicionar gasto em `TravelForm.css` convertido para CSS Grid responsivo abaixo de `1100px` (eliminando rolagem forçada de `980px`); gráficos do `Dashboard.css`, abas roláveis de `HeaderConfigForm.css` e grades de veículos/permissões/auditoria ajustados para desktop, tablet e celular.
- **Validação:** `npm run build` (`tsc -b && vite build`) executado com sucesso (`✓ 180 modules transformed`, saída `0`).
- **Deploy em Produção (`srv-web` — 2026-12-11 ~09:40):**
  - `npm run build:deploy` + `dotnet publish -c Release -o "C:\publish\ControleViagens"` concluídos com saída `0`.
  - Implantado em `\\srv-web\c$\inetpub\wwwroot\ControleViagenSite` via `app_offline.htm` + `robocopy` (`ROBOCOPY_EXIT:3`), preservando `appsettings.json`, `appsettings.Production.json`, `web.config` e `wwwroot\uploads`.
  - Validado `http://srv-web/ControleViagens/` (`HTTP 200`), novos bundles servidos (`index-DjtH-7_I.js` e `index-BAN5Wr9N.css`, `HTTP 200`) e log `stdout_20261211124022_9420.log` sem erros.
- **Ajuste rápido em Produção (`srv-web` — 2026-12-11 ~09:46):**
  - Removido `"de volta"` do título `<h1>` em `frontend/src/components/LoginSimple.tsx` (mantido apenas `"Bem-vindo"`).
  - Republicado (`npm run build:deploy` + `dotnet publish` + `robocopy` com `app_offline.htm` preservando configs e `uploads`); validado `http://srv-web/ControleViagens/` (`HTTP 200`, bundle `index-dk4EVpcM.js`).
- **Atualização de Versão e Novidades em Produção (`srv-web` — 2026-12-11 ~09:48):**
  - Versão incrementada de `1.0.1.0` para `1.0.1.1` em `frontend/src/constants.ts`.
  - Registrada a versão `1.0.1.1` (`11/12/2026`) no topo de `frontend/src/components/Novidades.tsx` resumindo todas as entregas recentes (UI/UX + responsividade, reembolsos extras, filtros por viagem selecionada, ordenação por data e blindagem de segurança).
  - Republicado em `srv-web` (`npm run build:deploy` + `dotnet publish` + `robocopy` com `app_offline.htm`); validado `http://srv-web/ControleViagens/` (`HTTP 200`, bundle `index-DZ0lxS93.js`).
- **Correções de Botão Primário no Painel Geral e Notificações (`srv-web` — 2026-12-11 ~09:58):**
  - Corrigida cor do texto do link `+ Nova Viagem` (`<Link className="page-header-primary-btn">`) no Painel Geral: regra global `html[data-theme='dark'] a` em `dark-theme.css` passou a excluir `.page-header-primary-btn`, `.page-header-secondary-btn` e `.notifications-item`, e `PageHeader.css` garantiu `color: #ffffff !important`.
  - Corrigido comportamento de **Notificações / Marcar lidas** em `NotificationsDropdown.tsx` e `NotificationsDropdown.css`: removida marcação automática silenciosa ao abrir o sino; adicionada persistência por item (`notificationsReadIds_v{APP_VERSION}`) e reconhecimento de aprovações pendentes (`notificationsAckPending`); clique em **Marcar lidas** remove o indicador vermelho no sino e nos itens, exibe feedback `"Todas as notificações foram marcadas como lidas."` e alterna para `"Tudo lido"`.
  - Republicado em `srv-web` (`npm run build:deploy` + `dotnet publish` + `robocopy` com `app_offline.htm` preservando configs/uploads); validado `http://srv-web/ControleViagens/` (`HTTP 200`, bundles `index-D0LxF-1i.js` e `index-BycNlnNJ.css`).
- **Versionamento e Push no GitHub (`luiz-ara/ControledeViagens` — 2026-12-11 ~11:13):**
  - Criado `.gitignore` na raiz bloqueando `appsettings*.json`, `.env*`, `web.config*`, `CONTEXT.md`, `/Program.cs`, `Backups/`, `Descartaveis/`, `*.sql` de backup, `wwwroot/uploads/`, `bin/`, `obj/`, `dist/` e `node_modules/`.
  - Criado template sanitizado `backend_csharp/ControleViagensAPI/appsettings.example.json`.
  - Repositório local inicializado em `main`, sincronizado sobre `origin/main` (`db8d28b`) mantendo `README.md` e enviado via `git push -u origin main`.
- **Documentação do Repositório (`README.md` — 2026-12-11 ~11:18):**
  - Atualizado `README.md` com visão geral da versão `1.0.1.1`, funcionalidades, stack tecnológica (.NET 9, EF Core/Pomelo MySQL, QuestPDF, ClosedXML, React 19, TypeScript 5.8, Vite 7, Chart.js), estrutura de diretórios, guia de configuração/execução/build e notas de segurança.
  - Enviado ao GitHub (`origin/main`).

---

## 2026-12-18 — Correção de PDF, Segurança de Sessão e Sistema de Temas (v1.0.1.2)

### 1. Correção do erro 500 na geração de PDF (todas as viagens)
- **Causa raiz:** as DLLs nativas do QuestPDF (`QuestPdfSkia.dll`, `qpdf.dll`, `libgcc_s_seh-1.dll`, `libstdc++-6.dll`, `libwinpthread-1.dll`) nunca chegaram ao servidor. A pasta `C:\publish\ControleViagens` estava obsoleta e o publish incremental não as incluía.
- **Correção:** publish em pasta limpa (apagar `C:\publish\ControleViagens` antes de todo `dotnet publish`). `ReportsController.GetTravelPdf` passou a registrar a exceção (`ILogger` + stdout) em vez de descartá-la.

### 2. Etapa 1 — Segurança
- **Tokens fora do `localStorage`:** JWT e refresh token ficam só nos cookies HttpOnly emitidos pelo backend; o navegador guarda apenas o marcador `authSession` (`frontend/src/utils/authSession.ts`, `getAuthToken()`). O refresh usa o cookie (`RefreshRequest.RefreshToken` agora é opcional). Migração automática de quem já estava logado.
- **Logout** chama `/api/auth/logout` (revoga refresh tokens e apaga os cookies).
- **Content-Security-Policy** adicionada em `Program.cs` (self + Google Fonts, `data:`/`blob:` para imagens e frames).
- **Logs:** removidos 24 `Console.WriteLine` de depuração (permissões, IDs, nomes, chaves de licença) e um `console.log` do token no `LoginForm.tsx`.
- **`FormatException` no startup** (`Program.cs`): chaves `{}` no SQL bruto escapadas (`{{ }}`); a limpeza de senhas/tokens legados em `AuditLogs` agora executa de fato.
- **Pendente:** aviso "Table 'auditlogs' already exists" (exige registrar `InitialCreate` em `__EFMigrationsHistory` no MySQL de produção).

### 3. Etapa 2 — Sistema de temas
- 176 cores fixas de destaque (índigo/azul/verde) convertidas em variáveis (`--accent*`, `--accent2*`, `--accent-hi*`) em 23 arquivos CSS.
- `frontend/src/styles/themes.css`: 5 paletas via `data-palette` sobre a base `data-theme`: **Clean Corporativo** (padrão, Inter, verde-esmeralda, fundo liso), **Azul Executivo**, **Claro Clássico**, **Escuro** e **Grafite**.
- `ThemePicker.tsx` no cabeçalho substitui o botão sol/lua; `useChartColors.ts` faz os gráficos do Painel Geral seguirem o tema.

### 4. Deploy (`srv-web` — 2026-12-18)
- Versão `1.0.1.2` registrada em `constants.ts` e `Novidades.tsx`; validado `HTTP 200`, CSP ativa, bundles `index-BtKO4aL5.js` / `index-JsoJ31bO.css`.
- **Migrations registradas em produção (2026-12-18 ~17:34):** `__EFMigrationsHistory` tinha só `20251001_000000_BaselineManual`; inseridos `20260623205502_InitialCreate`, `20260713115614_AddIsSupervisorAndTravelApprovalEnabled` e `20261210201059_AddEmployeeReimbursements` (schema já existente). Backup e rollback em `backups/EFMigrationsHistory_20261218_173413.sql` e `backups/ROLLBACK_EFMigrationsHistory_20261218_173413.sql`. Startup sem erros nem avisos.

### 5. Botões e Painel Geral (v1.0.1.3 — 2026-12-18)
- **Botões padronizados** (`styles/themes.css`): principal (cheio, cor do tema), secundário (contorno; inclui `btn-info`/`btn-success`), discreto (`btn-ghost`/`btn-link`) e perigo (`btn-danger`); altura 38px (32px no `btn-sm`), cantos 10px; ações de tabela em ícones 32px (38px no celular) com hover vermelho para excluir; `aria-busy` exibe spinner. No celular, `.page-header-primary-btn` vira botão flutuante.
- **Clique duplo bloqueado** em `TravelForm.tsx` (`runBusy`/`busyAction`): salvar viagem, PDF/Excel individual, totais, prestação em lote e relatórios agregados.
- **Confirmação ao excluir** gasto, anexo de gasto e tipo de documento.
- **Painel Geral** (`Dashboard.tsx`, `Dashboard.css`): filtro de período (persistido em `dashboardPeriod`), KPIs com variação vs. período anterior e sparkline, cards clicáveis (`/travels?start=&end=` e `?status=pending`), card "Aguardando Aprovação", bloco Atenção, gráfico mensal em destaque com rótulos mês/ano, rosca com total no centro e legenda embaixo no celular, clique no gráfico de status filtra as viagens, skeleton de carregamento.
- **Backend** `GET /api/travels/dashboard?from=&to=`: período por data de início, `previous` (período anterior de mesmo tamanho), `monthlyTravels`, série mensal por ano-mês (corrige meses de anos diferentes sobrepostos) e `attention` (gastos sem comprovante, reembolsos pendentes > 30 dias, aprovações paradas); erro 500 não expõe mais `ex.Message`.
- **TravelForm** aceita filtros iniciais pela URL (`status`, `start`, `end`).
- Deploy `srv-web`: `HTTP 200`, bundle `index-6sRwCiXS.js`, startup sem erros.

### 6. Nova Viagem abre o lançamento de gastos (v1.0.1.4 — 2026-12-18)
- **Causa:** os gastos dependem do Id da viagem (anexos usam `/{id}/expenses/upload`), então só existem no modal Editar Viagem; após "Cadastrar viagem" o modal fechava e voltava à lista.
- **Correção (`TravelForm.tsx`):** após o `POST /api/travels`, abre automaticamente o Editar Viagem da viagem criada (`handleEditTravel` com o Id retornado) com a mensagem "Viagem cadastrada! Agora lance os gastos abaixo."; aviso no modal de cadastro (`.travel-new-expenses-hint`).
- Deploy `srv-web`: `HTTP 200`, bundle `index-BKdJkw2k.js`, startup sem erros.

### 7. Faixa desalinhada em Reembolsos Extras Vinculados (v1.0.1.5 — 2026-12-18)
- **Causa:** a regra global `.app-container form:not(...)` de `modern-theme.css` aplicava fundo/borda de card a `form.reimbursement-inline-form`, que já fica dentro de um bloco-card, gerando uma faixa escura desalinhada atrás dos campos.
- **Correção (`TravelForm.css`):** `form.reimbursement-inline-form` com fundo transparente, sem borda/sombra/padding (o formulário do modal de reembolsos mantém seu card próprio).
- Deploy `srv-web`: `HTTP 200`, CSS `index-DO_1fZae.css`.

## 2026-12-21

### 1. Painel Geral: aprovação só quando ativa (v1.0.1.6)
- `GetDashboardData` lê `Configurations.TravelApprovalEnabled`: com aprovação desativada, `pendingApprovalsCount` = 0 e `attention.approvalEnabled` = false.
- `Dashboard.tsx` esconde o card "Aguardando Aprovação" e ajusta a mensagem de "Tudo em ordem" quando a aprovação está desativada (caso da Sino).
- Deploy em srv-web ok (HTTP 200, startup limpo).

### 2. Responsividade de todas as telas (v1.0.1.7)
- Revisão com Playwright (Vite local + API simulada) em 1920, 1366, 768 e 390 px, nas 9 telas principais.
- Usuários (limite de 1200px) e Novidades (caixa de 960px) agora ocupam toda a largura.
- Filtros: Pesquisar/Limpar sem quebra de linha.
- Celular: o `backdrop-filter` do `.page-header` prendia o botão flutuante "+ Novo" dentro do cabeçalho (cobrindo o título); removido no mobile, e o botão fica acima do rodapé.
- Painel: os chips de período não esticam mais (rolagem horizontal no celular).
- Listas (Viagens, Funcionários, Veículos, Usuários, Permissões) abrem em cartões por padrão em telas de até 640px, se o usuário ainda não escolheu o formato.
- Ajustes em `styles/themes.css` (bloco "Responsividade — ajustes globais").

### 3. Revisão de permissões e segurança (v1.0.1.8)
- Viagens: `PUT /travels/{id}` não altera mais o status (só admin); `PUT /travels/{id}/status`, aprovar e recusar exigem aprovador (admin, `travels:approve` ou supervisor ativo) e bloqueiam a própria viagem; `pending-count` retorna 0 para quem não aprova.
- Funcionários: sem `employees:update`, o usuário só cadastra/edita a si mesmo e não altera supervisor, situação ou vínculo; `GET /employees/{id}` exige o próprio cadastro, `employees:read_all` ou gestão.
- Reembolsos: quitar/reabrir exige `reimbursements:pay` (admin tem); `Forbid("msg")` (erro 500) trocado por 403 JSON.
- Papéis: `users:view` não edita mais permissões de papéis; resposta de erro sem stack trace.
- Front: rotas de Usuários/Papéis/Auditoria aceitam `users:view`, `roles:read` e `audit:read`; botão Quitar só com `reimbursements:pay`.
- Banco: seed de inicialização criou `employees:read_all`, `employees:read_own`, `travels:approve`, `reimbursements:pay` (ids 46–49), sem vínculo a papéis. Backup em `backups/permissoes_antes_v1.0.1.8.sql`, rollback em `backups/rollback_permissoes_v1.0.1.8.sql`.

### 4. Download de PDF no Chrome (v1.0.1.9)
- Causa: `openPdfInNewTab` usava `window.open(url,'_blank','noopener')`, que sempre retorna null; o código tratava como pop-up bloqueado e revogava o blob na hora. O visualizador do Chrome relê o blob ao baixar, daí o erro "Verifique a ligação à Internet".
- Correção: abre sem noopener (zera `opener` manualmente) e não revoga o blob. Deploy só do frontend (wwwroot).

## 2026-12-22

### 1. Relatórios de viagens: filtros e novos relatórios (v1.0.1.10)
- Modal Relatórios (`TravelForm.tsx`) com filtros próprios (`reportFilters`): funcionário, veículo, status, destino e período. Iniciam com os filtros da tela e não alteram a lista; com viagens marcadas, valem só as marcadas (botão "Desmarcar e usar filtros").
- Novos endpoints Excel em `ReportsController.cs` (`reports:read`, mesmo escopo por usuário): `expenses-by-employee`, `expenses-by-type`, `expenses-by-month` e `expenses-detailed`.
- O período filtra pela data da viagem; o relatório por mês agrupa pela data do gasto (sem data, usa o início da viagem).
- Deploy em srv-web: HTTP 200, bundle `index-CAD3M8KQ.js`, startup sem erros. Geração dos Excel ainda não testada com usuário logado.
- Rollback: `backups/site_antes_v1.0.1.10` (sem appsettings, web.config, uploads e `wwwroot/config`); copiar de volta com `app_offline.htm`.
