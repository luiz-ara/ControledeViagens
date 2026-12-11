# Sistema de Controle de Viagens Corporativas

## 📋 Visão Geral

Sistema completo para gerenciamento de viagens corporativas, desenvolvido com arquitetura moderna e tecnologias atuais. O sistema permite controle de funcionários, viagens, gastos, veículos e usuários com sistema robusto de permissões e autenticação.

## 🏗️ Arquitetura

### Backend (.NET Core Web API)
- **Framework**: ASP.NET Core 9.0
- **Banco de Dados**: MySQL com Entity Framework Core
- **Autenticação**: JWT (JSON Web Tokens)
- **Autorização**: Sistema de roles e permissões granular
- **Multi-tenancy**: Suporte a múltiplos tenants
- **Documentação**: Swagger/OpenAPI

### Frontend (React + TypeScript)
- **Framework**: React 18 com TypeScript
- **Build Tool**: Vite
- **Roteamento**: React Router v6
- **HTTP Client**: Axios com interceptors
- **UI**: CSS customizado com variáveis de tema
- **Notificações**: Sistema de Toast personalizado

## 🚀 Tecnologias Utilizadas

### Backend
- **ASP.NET Core 9.0** - Framework web moderno
- **Entity Framework Core** - ORM para acesso a dados
- **MySQL** - Banco de dados relacional
- **JWT Bearer Authentication** - Autenticação stateless
- **BCrypt** - Criptografia de senhas
- **Swagger/OpenAPI** - Documentação da API
- **AutoMapper** - Mapeamento de objetos
- **FluentValidation** - Validação de dados

### Frontend
- **React 18** - Biblioteca de interface de usuário
- **TypeScript** - Tipagem estática
- **Vite** - Build tool e dev server
- **React Router v6** - Roteamento client-side
- **Axios** - Cliente HTTP
- **React Icons** - Ícones SVG
- **CSS3** - Estilização com variáveis customizadas

### Banco de Dados
- **MySQL 8.0+** - Sistema de gerenciamento de banco relacional
- **Migrações EF Core** - Versionamento do schema
- **Índices otimizados** - Performance de consultas

## 📁 Estrutura do Projeto

```
ControleViagens/
├── backend_csharp/
│   └── ControleViagensAPI/
│       ├── Controllers/          # Controladores da API
│       ├── Models/              # Entidades do domínio
│       ├── Data/                # Contexto do EF e configurações
│       ├── Services/            # Lógica de negócio
│       ├── Middleware/          # Middlewares customizados
│       ├── Attributes/          # Atributos de validação
│       └── Migrations/          # Migrações do banco
├── frontend/
│   ├── src/
│   │   ├── components/          # Componentes React
│   │   ├── types/              # Definições TypeScript
│   │   ├── config.ts           # Configurações da API
│   │   └── api.ts              # Cliente HTTP configurado
│   └── dist/                   # Build de produção
└── docs/                       # Documentação do projeto
```

## 🔧 Funcionalidades Principais

### 1. Sistema de Autenticação e Autorização
- **Login seguro** com JWT tokens
- **Refresh tokens** para renovação automática
- **Sistema de roles** (Admin, Manager, Employee)
- **Permissões granulares** por funcionalidade
- **Multi-tenancy** para isolamento de dados

### 2. Gerenciamento de Funcionários
- **CRUD completo** de funcionários
- **Validação de dados** robusta
- **Busca e filtros** avançados
- **Relacionamento** com usuários do sistema

### 3. Controle de Viagens
- **Criação e edição** de viagens
- **Gestão de gastos** com anexos de imagens
- **Relacionamento** com funcionários e veículos
- **Validações** de datas e valores
- **Upload de comprovantes** de gastos

### 4. Gestão de Veículos
- **Cadastro completo** de veículos
- **Controle de disponibilidade**
- **Relacionamento** com viagens
- **Validação** de dados técnicos

### 5. Administração de Usuários
- **Criação e edição** de usuários
- **Atribuição de roles** e permissões
- **Configurações personalizadas** por usuário
- **Gestão de licenças** de acesso

### 6. Sistema de Configurações
- **Personalização visual** (logos, cores)
- **Configurações globais** da empresa
- **Temas personalizáveis** por usuário
- **Configurações de relatórios**

### 7. Relatórios e Dashboard
- **Dashboard interativo** com métricas
- **Relatórios personalizáveis**
- **Exportação** em múltiplos formatos
- **Filtros avançados** de dados

## 🛠️ Instalação e Configuração

### Pré-requisitos
- .NET 9.0 SDK
- Node.js 18+ e npm
- MySQL 8.0+
- Visual Studio Code ou Visual Studio

### Backend
```bash
cd backend_csharp/ControleViagensAPI
dotnet restore
dotnet ef database update
dotnet run
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Configuração do Banco
1. Criar banco MySQL
2. Configurar connection string em `appsettings.json`
3. Executar migrações: `dotnet ef database update`

## 🔐 Segurança

### Autenticação
- **JWT tokens** com expiração configurável
- **Refresh tokens** para renovação automática
- **BCrypt** para hash de senhas
- **Validação** de tokens em todas as requisições

### Autorização
- **Sistema de roles** hierárquico
- **Permissões granulares** por funcionalidade
- **Middleware** de autorização customizado
- **Validação** de permissões no frontend e backend

### Dados
- **Multi-tenancy** para isolamento
- **Validação** de entrada em todas as APIs
- **Sanitização** de dados sensíveis
- **Logs** de auditoria para ações críticas

## 📊 Performance

### Backend
- **Entity Framework** com consultas otimizadas
- **Índices** de banco para performance
- **Caching** de configurações
- **Compressão** de respostas

### Frontend
- **Lazy loading** de componentes
- **Code splitting** automático
- **Otimização** de imagens
- **Cache** de requisições HTTP

## 🧪 Testes

### Backend
- **Testes unitários** com xUnit
- **Testes de integração** com TestServer
- **Mocking** de dependências
- **Cobertura** de código

### Frontend
- **Testes unitários** com Jest
- **Testes de componentes** com React Testing Library
- **Testes E2E** com Cypress
- **Validação** de acessibilidade

## 📈 Monitoramento

### Logs
- **Structured logging** com Serilog
- **Níveis** de log configuráveis
- **Correlação** de requisições
- **Alertas** automáticos

### Métricas
- **Performance** de APIs
- **Uso** de recursos
- **Erros** e exceções
- **Dashboards** em tempo real

## 🔄 CI/CD

### Pipeline
- **GitHub Actions** para automação
- **Build** automático em commits
- **Testes** automatizados
- **Deploy** em ambientes

### Ambientes
- **Development** - Desenvolvimento local
- **Staging** - Testes de integração
- **Production** - Ambiente de produção

## 📚 Documentação da API

A documentação completa da API está disponível via Swagger:
- **URL**: `http://localhost:5100/swagger`
- **Autenticação**: Bearer token JWT
- **Exemplos**: Requisições e respostas
- **Schemas**: Modelos de dados detalhados

## 🤝 Contribuição

### Padrões de Código
- **C#**: Convenções Microsoft
- **TypeScript**: ESLint + Prettier
- **Commits**: Conventional Commits
- **Branches**: GitFlow

### Processo
1. Fork do repositório
2. Branch para feature/fix
3. Desenvolvimento com testes
4. Pull request com descrição
5. Code review obrigatório
6. Merge após aprovação

## 📞 Suporte

### Contato
- **Desenvolvedor**: Luiz Eduardo Ramalho Araujo
- **Email**: luiz@admin.com
- **Documentação**: `/docs` folder

### Issues
- **Bug reports**: Use template de bug
- **Feature requests**: Use template de feature
- **Documentação**: Issues de documentação

## 📄 Licença

Este projeto é proprietário e confidencial. Todos os direitos reservados.

---

**Desenvolvido com ❤️ por Luiz Eduardo Ramalho Araujo**
