# Documentação - Controle de Viagens

Gerado em: 2025-10-06

## Visão Geral
Sistema com backend ASP.NET Core (API REST) e frontend React + Vite + TypeScript. Autenticação JWT com refresh, autorização baseada em papéis/permissões e persistência MySQL via Entity Framework Core. Deploy do frontend integrado ao wwwroot do backend.

## Tecnologias
- Backend: .NET 9, ASP.NET Core Web API, Entity Framework Core (MySQL), Swagger/OpenAPI, JWT, BCrypt
- Frontend: React 19, TypeScript 5, Vite 7, Axios, React Router 7, react-icons, Chart.js
- Dev/Build: Vite (porta 3001), deploy copia dist para `backend_csharp/ControleViagensAPI/wwwroot`

## Backend
- Projeto: `backend_csharp/ControleViagensAPI`
- URL: `http://0.0.0.0:5100`
- CORS: AllowAll
- Swagger: habilitado em desenvolvimento
- Autenticação: JWT Bearer (clock skew 0)
- Banco: MySQL (`DefaultConnection`), migrações + ajustes de schema em runtime
- Middleware: `TenantValidationMiddleware`, `AuthMiddleware`
- Serviços: `AuthService`, `TokenService`, `TenantProvider`

### Pipeline HTTP
1. DefaultFiles/StaticFiles (serve SPA do wwwroot)
2. CORS
3. Authentication
4. TenantValidation (X-Tenant-Id)
5. Authorization
6. AuthMiddleware
7. MapControllers
8. Fallback `index.html`

### Modelos principais
User, Role, Permission, RolePermission, Employee, Travel, Expense, Vehicle, License, UserLicense, UserSettings, Configuration, RefreshToken.

### Controllers e Endpoints (resumo)
- Auth: `/api/auth/login`, `/api/auth/login-tenant`, `/api/auth/refresh`
- Users: CRUD usuários; settings; upload de logo
- Roles: CRUD papéis; atribuição de permissões
- Permissions: CRUD permissões
- Employees: CRUD funcionários
- Travels: CRUD viagens; despesas add/remove; upload anexo; dashboard
- Vehicles: CRUD veículos
- Config: GET/PUT config; upload logos; tipos de documento
- Reports: relatórios viagens/funcionários; PDF/Excel
- UserLicenses: listar/criar/toggle/renew
- Admin/Home: diagnóstico e status

### Segurança
- Authorization: `Bearer <token>`
- `X-Tenant-Id` em cenários multi-tenant
- Produção: restringir CORS e validar issuer/audience

## Frontend
- Local: `frontend/`
- Dev: Vite (porta 3001)
- Build: `npm run build` e `npm run build:deploy` (copia `dist` para `wwwroot`)
- Integração API: `src/api.ts` (axios + interceptors)
  - Envia Authorization e X-Tenant-Id
  - Em 401: tenta refresh (`/api/auth/refresh`) e repete a requisição

### Roteamento e proteção
- React Router + `PrivateRoute` (verifica token/permissões em `localStorage`)
- Admin tem acesso amplo; demais rotas exigem permissões

### Componentes principais
- Dashboard (Chart.js)
- LoginSimple / LoginTenant (autenticação)
- EmployeeForm (funcionários)
- TravelForm (viagens, despesas, anexos)
- VehicleManagement (veículos)
- HeaderConfigForm (títulos/cores/logos)
- UserManagement (usuários)
- RolePermissionManagement (papéis/permissões)

### CSS e Tema
- CSS por componente (`*.css`)
- Variáveis: `--theme-color`, `--secondary-color`, `--theme-gradient-start`, `--theme-gradient-end`
- Preferências salvas em `localStorage` (ex.: `themeVars`)

## Fluxo de Login
1. Login (`/api/auth/login` ou `login-tenant`)
2. Salva `accessToken`, `refreshToken`, `tenantId` no `localStorage`
3. Interceptors incluem cabeçalhos; em 401 faz refresh
4. Logout limpa `localStorage`

## Como executar
- Backend: executar ControleViagensAPI (porta 5100)
- Frontend: `npm install` e `npm run dev` (3001) ou `npm run build:deploy`

## Anexos
- Frontend publicado em `backend_csharp/ControleViagensAPI/wwwroot`
- Uploads em `wwwroot/uploads`
