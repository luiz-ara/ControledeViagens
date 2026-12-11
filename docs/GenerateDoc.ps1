$ErrorActionPreference = 'Stop'

function Add-Heading($doc, $text, $level) {
    $p = $doc.Paragraphs.Add()
    $p.Range.Text = $text
    # Evitar estilos localizados: formatar manualmente
    switch ($level) {
        1 { $p.Range.Font.Size = 20; $p.Range.Font.Bold = $true }
        2 { $p.Range.Font.Size = 16; $p.Range.Font.Bold = $true }
        3 { $p.Range.Font.Size = 14; $p.Range.Font.Bold = $true }
        default { $p.Range.Font.Size = 12; $p.Range.Font.Bold = $true }
    }
    $p.Range.InsertParagraphAfter() | Out-Null
}

function Add-Text($doc, $text) {
    $p = $doc.Paragraphs.Add()
    $p.Range.Text = $text
    $p.Range.Font.Size = 12
    $p.Range.Font.Bold = $false
    $p.Range.InsertParagraphAfter() | Out-Null
}

$word = New-Object -ComObject Word.Application
$word.Visible = $false
$doc = $word.Documents.Add()

Add-Heading $doc "Documentacao Controle de Viagens" 1
Add-Text    $doc ("Gerado em " + (Get-Date).ToString("yyyy-MM-dd HH:mm"))

Add-Heading $doc "Visao Geral" 2
Add-Text    $doc "Backend ASP.NET Core API REST e frontend React com Vite TypeScript. Autenticacao JWT, permissoes por papeis, MySQL via EF Core."

Add-Heading $doc "Tecnologias" 2
Add-Text    $doc "Backend: .NET 9; ASP.NET Core Web API; EF Core (MySQL); Swagger/OpenAPI; JWT; BCrypt"
Add-Text    $doc "Frontend: React 19; TypeScript 5; Vite 7; Axios; React Router 7; react-icons; Chart.js"
Add-Text    $doc "CSS: estilos por componente (.css) e variaveis CSS para tema"

Add-Heading $doc "Backend" 2
Add-Text    $doc "Projeto: backend_csharp/ControleViagensAPI; URL: http://0.0.0.0:5100; CORS: AllowAll"
Add-Text    $doc "Autenticacao: JWT Bearer; refresh token em /api/auth/refresh"
Add-Text    $doc "Banco: MySQL; migracoes e ajustes de schema em runtime"
Add-Text    $doc "Middleware: TenantValidationMiddleware; AuthMiddleware"
Add-Text    $doc "Servicos: AuthService; TokenService; TenantProvider"

Add-Heading $doc "Modelos" 3
Add-Text    $doc "User; Role; Permission; RolePermission; Employee; Travel; Expense; Vehicle; License; UserLicense; UserSettings; Configuration; RefreshToken"

Add-Heading $doc "Endpoints" 3
Add-Text    $doc "Auth: login e refresh"
Add-Text    $doc "Users: CRUD de usuarios; /api/users/{id}/settings; uploads"
Add-Text    $doc "Roles: CRUD de papeis; atribuicao de permissoes"
Add-Text    $doc "Permissions: CRUD de permissoes"
Add-Text    $doc "Employees: CRUD de funcionarios"
Add-Text    $doc "Travels: CRUD de viagens; despesas add/remove; uploads; /api/travels/dashboard"
Add-Text    $doc "Vehicles: CRUD de veiculos"
Add-Text    $doc "Config: leitura/atualizacao de configuracoes; upload de logos; tipos de documento"
Add-Text    $doc "Reports: relatorios de viagens/funcionarios; export PDF e Excel"

Add-Heading $doc "Pipeline HTTP" 3
Add-Text    $doc "DefaultFiles; StaticFiles; CORS; Authentication; TenantValidation; Authorization; AuthMiddleware; MapControllers; Fallback index.html"

Add-Heading $doc "Frontend" 2
Add-Text    $doc "Vite porta 3001; plugin React; build e deploy para wwwroot"
Add-Text    $doc "Axios interceptors: injeta Authorization e X-Tenant-Id; fila de refresh 401"

Add-Heading $doc "Componentes" 3
Add-Text    $doc "Dashboard; LoginSimple; LoginTenant; EmployeeForm; TravelForm; VehicleManagement; HeaderConfigForm; UserManagement; RolePermissionManagement"

# --- Enriquecimento: Detalhes de Controllers e Endpoints ---
Add-Heading $doc "Controllers e Endpoints (Detalhes)" 2

Add-Heading $doc "AuthController" 3
Add-Text    $doc "POST /api/auth/login (LoginSimple): body { username, password } => { accessToken, refreshToken, user, permissions }"
Add-Text    $doc "POST /api/auth/login-tenant (LoginTenant): body { tenantId, username, password } => tokens e metadados"
Add-Text    $doc "POST /api/auth/refresh: body { refreshToken, tenantId } => { accessToken, refreshToken? }"

Add-Heading $doc "UsersController" 3
Add-Text    $doc "GET /api/users => lista paginada de usuarios"
Add-Text    $doc "GET /api/users/{id} => detalhes do usuario"
Add-Text    $doc "POST /api/users => cria usuario; body UserCreateDTO (username, email, roleId, password)"
Add-Text    $doc "PUT /api/users/{id} => atualiza usuario; body UserUpdateDTO"
Add-Text    $doc "DELETE /api/users/{id} => remove usuario"
Add-Text    $doc "GET /api/users/{id}/settings => retorna UserSettings"
Add-Text    $doc "PUT /api/users/{id}/settings => atualiza UserSettings (reportTitle, themeColor, logos)"
Add-Text    $doc "POST /api/users/{id}/upload-logo => multipart/form-data com arquivo de logo"

Add-Heading $doc "RolesController" 3
Add-Text    $doc "GET /api/roles; GET /api/roles/{id}"
Add-Text    $doc "POST /api/roles => cria papel (name, description)"
Add-Text    $doc "PUT /api/roles/{id} => atualiza papel"
Add-Text    $doc "DELETE /api/roles/{id} => remove papel"
Add-Text    $doc "GET /api/roles/permissions => lista de permissoes"
Add-Text    $doc "POST /api/roles/{roleId}/permissions => adiciona permissao (body PermissionUpdateDTO)"

Add-Heading $doc "PermissionsController" 3
Add-Text    $doc "GET /api/permissions; GET /api/permissions/{id}"
Add-Text    $doc "POST /api/permissions => cria permissao (name, description)"
Add-Text    $doc "PUT /api/permissions/{id} => atualiza permissao"
Add-Text    $doc "DELETE /api/permissions/{id} => remove permissao"

Add-Heading $doc "EmployeesController" 3
Add-Text    $doc "GET /api/employees; GET /api/employees/{id}"
Add-Text    $doc "POST /api/employees => cria funcionario (EmployeeCreateDTO)"
Add-Text    $doc "PUT /api/employees/{id} => atualiza funcionario (EmployeeUpdateDTO)"
Add-Text    $doc "DELETE /api/employees/{id} => remove funcionario"

Add-Heading $doc "TravelsController" 3
Add-Text    $doc "GET /api/travels => lista viagens (filtrada por permissoes read_all/read_own)"
Add-Text    $doc "GET /api/travels/{id} => detalhes da viagem"
Add-Text    $doc "POST /api/travels => cria viagem (Travel)"
Add-Text    $doc "PUT /api/travels/{id} => atualiza viagem"
Add-Text    $doc "DELETE /api/travels/{id} => remove viagem"
Add-Text    $doc "POST /api/travels/{id}/expenses => adiciona despesa (JSON)"
Add-Text    $doc "DELETE /api/travels/{id}/expenses/{index} => remove despesa"
Add-Text    $doc "POST /api/travels/{id}/attachments => upload de anexo (IFormFile)"
Add-Text    $doc "GET /api/travels/dashboard => dados de dashboard (cards/graficos)"

Add-Heading $doc "VehiclesController" 3
Add-Text    $doc "GET /api/vehicles; GET /api/vehicles/{id}"
Add-Text    $doc "POST /api/vehicles => cria veiculo"
Add-Text    $doc "PUT /api/vehicles/{id} => atualiza veiculo"
Add-Text    $doc "DELETE /api/vehicles/{id} => remove veiculo"

Add-Heading $doc "ConfigController" 3
Add-Text    $doc "GET /api/config => configuracao global (companyName, logos, cores)"
Add-Text    $doc "PUT /api/config => atualiza configuracao"
Add-Text    $doc "POST /api/config/upload-logo?type=report|company => upload de logos"
Add-Text    $doc "GET /api/config/expense-document-types; POST /api/config/expense-document-types => tipos de documento"

Add-Heading $doc "ReportsController" 3
Add-Text    $doc "GET /api/reports/travels?startDate&endDate&status => relatorio de viagens"
Add-Text    $doc "GET /api/reports/employees?startDate&endDate => relatorio de funcionarios"
Add-Text    $doc "GET /api/reports/travel/{id}/pdf => PDF; GET /api/reports/travel/{id}/excel => Excel"

Add-Heading $doc "UserLicensesController" 3
Add-Text    $doc "GET /api/user-licenses/{userId} => licencas por usuario"
Add-Text    $doc "POST /api/user-licenses => cria; POST /api/user-licenses/{id}/toggle => ativa/desativa; POST /api/user-licenses/{id}/renew => renova"

Add-Heading $doc "Admin/Home Controllers (suporte/debug)" 3
Add-Text    $doc "Admin: rotas de teste/diagnostico (permissoes, queries, integracao)"
Add-Text    $doc "Home: /api/home/index e /api/home/apiinfo para status/diagnostico basico"

# --- Enriquecimento: Detalhes de componentes Frontend ---
Add-Heading $doc "Componentes Frontend (Detalhes)" 2
Add-Text    $doc "LoginSimple/LoginTenant: autentica e armazena tokens/tenant no localStorage"
Add-Text    $doc "HeaderConfigForm: edita titulo/cores/logos; salva em UserSettings ou Config global"
Add-Text    $doc "EmployeeForm: CRUD de funcionarios; validacao e feedback de erros"
Add-Text    $doc "TravelForm: CRUD de viagens; gerencia despesas e anexos; integra com dashboard"
Add-Text    $doc "VehicleManagement: CRUD de veiculos"
Add-Text    $doc "UserManagement: gestao de usuarios, papéis e logos"
Add-Text    $doc "RolePermissionManagement: atribuicao de permissoes a papeis"
Add-Text    $doc "Dashboard: cards e graficos (Chart.js) com dados de /api/travels/dashboard"

# --- Enriquecimento: Detalhes de CSS/Tema ---
Add-Heading $doc "CSS/Tema (Detalhes)" 2
Add-Text    $doc "Variaveis CSS: --theme-color, --secondary-color, --theme-gradient-start/end; aplicadas no carregamento"
Add-Text    $doc "Armazenamento: preferencias de tema em localStorage (themeVars)"
Add-Text    $doc "Acessibilidade: contrastes e fontes ajustados via variaveis"

Add-Heading $doc "Rotas e Permissoes" 3
Add-Text    $doc "React Router com PrivateRoute; admin com acesso amplo; demais com permissoes especificas (ex: employees:read; travels:read_own; travels:read_all)"

Add-Heading $doc "CSS e Temas" 3
Add-Text    $doc "Arquivos .css por tela; variaveis CSS aplicadas dinamicamente (themeColor; secondary; gradientes)"

Add-Heading $doc "Execucao" 2
Add-Text    $doc "Backend: executar ControleViagensAPI (porta 5100). Frontend: npm install; npm run dev (3001) ou npm run build:deploy"

$out = Join-Path (Get-Location) "Documentacao_ControleViagens.docx"
$doc.SaveAs2($out, 12)
$doc.Close()
$word.Quit()
Write-Output ("Gerado " + $out)


