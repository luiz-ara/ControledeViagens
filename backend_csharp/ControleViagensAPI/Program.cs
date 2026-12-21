using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using System.Text;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using ControleViagensAPI.Middleware;
using ControleViagensAPI.Models;
using ControleViagensAPI.Data;
using Microsoft.OpenApi.Models;
using ControleViagensAPI.Services;

/// <summary>
/// Classe principal do programa que configura e inicializa a aplicação ASP.NET Core
/// Responsável por configurar serviços, middleware, autenticação e inicializar o banco de dados
/// </summary>

// Cria o builder da aplicação ASP.NET Core
var builder = WebApplication.CreateBuilder(args);

// ===== CONFIGURAÇÃO DOS SERVIÇOS =====
        
        // Configuração dos controladores com opções JSON personalizadas
        // Ignora referências circulares e formata o JSON para melhor legibilidade
        builder.Services.AddControllers()
            .AddJsonOptions(options =>
            {
                // Ignora referências circulares para evitar loops infinitos na serialização
                options.JsonSerializerOptions.ReferenceHandler = System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles;
                // Formata o JSON com indentação para facilitar debug
                options.JsonSerializerOptions.WriteIndented = true;
            });
        
        // Adiciona serviços para descoberta automática de endpoints da API
        builder.Services.AddEndpointsApiExplorer();
        
        // Configuração do Swagger
        builder.Services.AddSwaggerGen(c =>
        {
            c.SwaggerDoc("v1", new OpenApiInfo
            {
                Title = "Controle de Viagens API",
                Version = "v1",
                Description = "API para gerenciamento de viagens corporativas",
                Contact = new OpenApiContact
                {
                    Name = "Suporte",
                    Email = "suporte@example.com"
                }
            });
            
            // Habilitar o uso de anotações do Swagger (removido para compatibilidade)
            // c.EnableAnnotations();
            
            // Configuração para autenticação JWT no Swagger
            c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
            {
                Description = "JWT Authorization header usando o esquema Bearer. Exemplo: \"Authorization: Bearer {token}\"",
                Name = "Authorization",
                In = ParameterLocation.Header,
                Type = SecuritySchemeType.ApiKey,
                Scheme = "Bearer"
            });
            
            c.AddSecurityRequirement(new OpenApiSecurityRequirement
            {
                {
                    new OpenApiSecurityScheme
                    {
                        Reference = new OpenApiReference
                        {
                            Type = ReferenceType.SecurityScheme,
                            Id = "Bearer"
                        }
                    },
                    Array.Empty<string>()
                }
            });
        });

        // Configuração de URLs
        // Não force URL quando rodando atrás do IIS (ANCM define ASPNETCORE_PORT)
        var ancmPort = Environment.GetEnvironmentVariable("ASPNETCORE_PORT");
        if (string.IsNullOrWhiteSpace(ancmPort))
        {
            var urlsFromConfig = builder.Configuration["ASPNETCORE_URLS"];
            if (!string.IsNullOrWhiteSpace(urlsFromConfig))
            {
                builder.WebHost.UseUrls(urlsFromConfig);
            }
            else
            {
                // Porta padrão para desenvolvimento local sem conflitar com 5000/5100
                builder.WebHost.UseUrls("http://0.0.0.0:5002");
            }
        }

        // Configuração do banco de dados
        var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
        builder.Services.AddScoped<AuditSaveChangesInterceptor>();
        builder.Services.AddDbContext<ApplicationDbContext>((sp, options) =>
        {
            var interceptor = sp.GetRequiredService<AuditSaveChangesInterceptor>();
            options
                .UseMySql(connectionString, ServerVersion.Parse("10.5.23-MariaDB"))
                .AddInterceptors(interceptor);
        });

        // Configuração do CORS
        builder.Services.AddCors(options =>
        {
            options.AddPolicy("AllowAll", policy =>
            {
                var origins = builder.Configuration.GetSection("CorsOrigins").Get<string[]>()
                              ?? new[] { 
                                  "http://localhost:5173", 
                                  "http://localhost:3000", 
                                  "http://localhost:3001",
                                  "http://127.0.0.1:3001",
                                  "http://localhost:5100", 
                                  "https://localhost:5100" 
                              };
                
                policy.WithOrigins(origins)
                       .AllowAnyMethod()
                       .AllowAnyHeader()
                       .AllowCredentials();
            });
        });

        // JWT settings
        builder.Services.Configure<JwtSettings>(builder.Configuration.GetSection("JwtSettings"));

        builder.Services.AddHttpContextAccessor();
        builder.Services.AddScoped<ITenantProvider, TenantProvider>();
        builder.Services.AddScoped<ITokenService, TokenService>();
        
        // Registrar Caching e Auditoria Assíncrona
        builder.Services.AddMemoryCache();
        builder.Services.AddSingleton<IAuditQueue, AuditQueue>();
        builder.Services.AddHostedService<AuditProcessingService>();
        builder.Services.AddHostedService<AuditRetentionService>();

        // Rate limiting para proteger endpoints de autenticação contra força bruta
        builder.Services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.AddPolicy("auth", httpContext =>
            {
                var remoteIp = httpContext.Request.Headers["X-Forwarded-For"].FirstOrDefault()?.Split(',').FirstOrDefault()?.Trim()
                               ?? httpContext.Connection.RemoteIpAddress?.ToString()
                               ?? "unknown";
                return RateLimitPartition.GetFixedWindowLimiter(remoteIp, _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = 15,
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0,
                    AutoReplenishment = true
                });
            });
        });

        // Configuração da autenticação JWT
        var jwtSettings = builder.Configuration.GetSection("JwtSettings");
        var secret = jwtSettings["Secret"] ?? jwtSettings["SecretKey"];
        if (string.IsNullOrWhiteSpace(secret) || secret.Length < 32)
        {
            throw new InvalidOperationException("JwtSettings:Secret não configurado ou inseguro (mínimo 32 caracteres).");
        }
        var key = Encoding.UTF8.GetBytes(secret);

        builder.Services.AddAuthentication(options =>
        {
            options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
            options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
        }).AddJwtBearer(options =>
        {
            options.RequireHttpsMetadata = false;
            options.SaveToken = true;
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuerSigningKey = true,
                IssuerSigningKey = new SymmetricSecurityKey(key),
                ValidateIssuer = false,
                ValidateAudience = false,
                ValidateLifetime = true,
                ClockSkew = TimeSpan.Zero
            };
            options.Events = new JwtBearerEvents
            {
                OnMessageReceived = context =>
                {
                    var token = context.Request.Cookies["accessToken"];
                    if (!string.IsNullOrEmpty(token))
                    {
                        context.Token = token;
                    }
                    return Task.CompletedTask;
                }
            };
        });

        // Registrar serviços da aplicação
        builder.Services.AddScoped<ControleViagensAPI.Services.AuthService>();
        builder.Services.Configure<EmailSettings>(builder.Configuration.GetSection("Email"));
        builder.Services.AddScoped<IEmailService, EmailService>();

        var app = builder.Build();

        // Middleware global para tratamento de exceções
        app.UseMiddleware<ControleViagensAPI.Middleware.ExceptionHandlingMiddleware>();

        // Headers HTTP de segurança
        app.Use(async (context, next) =>
        {
            context.Response.OnStarting(() =>
            {
                var headers = context.Response.Headers;
                headers["X-Content-Type-Options"] = "nosniff";
                headers["X-Frame-Options"] = "SAMEORIGIN";
                headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
                headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()";
                headers["X-XSS-Protection"] = "0";
                headers["Content-Security-Policy"] =
                    "default-src 'self'; script-src 'self'; " +
                    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
                    "font-src 'self' data: https://fonts.gstatic.com; " +
                    "img-src 'self' data: blob:; connect-src 'self'; frame-src 'self' blob:; " +
                    "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";
                headers.Remove("Server");
                headers.Remove("X-Powered-By");
                return Task.CompletedTask;
            });
            await next();
        });

        // /ControleViagens sem barra final quebra resolucao de assets relativos no navegador
        app.Use(async (context, next) =>
        {
            var path = context.Request.Path.Value ?? string.Empty;
            if (HttpMethods.IsGet(context.Request.Method)
                && path.Equals("/ControleViagens", StringComparison.OrdinalIgnoreCase))
            {
                context.Response.Redirect("/ControleViagens/", permanent: false);
                return;
            }
            await next();
        });

        // IIS: URL publica com /ControleViagens/... mas o aplicativo nao recebe PathBase (ex.: site na raiz
        // fisica + alias ou rewrite). Sem reescrita, /ControleViagens/assets/*.js nao mapeia para wwwroot/assets/
        // e o SPA pode devolver HTML no lugar do JS (tela branca / erro de conteudo).
        app.Use((context, next) =>
        {
            if (context.Request.PathBase.HasValue)
            {
                return next();
            }

            var path = context.Request.Path.Value ?? string.Empty;
            if (path.Equals("/ControleViagens", StringComparison.OrdinalIgnoreCase)
                || path.StartsWith("/ControleViagens/", StringComparison.OrdinalIgnoreCase))
            {
                var tail = path.Length <= "/ControleViagens".Length
                    ? "/"
                    : path.Substring("/ControleViagens".Length);
                context.Request.Path = tail.Length == 0 ? new PathString("/") : new PathString(tail);
            }

            return next();
        });

        // Configure the HTTP request pipeline.
        if (app.Environment.IsDevelopment())
        {
            app.UseSwagger();
            app.UseSwaggerUI(c => 
            {
                c.SwaggerEndpoint("/swagger/v1/swagger.json", "Controle de Viagens API v1");
                c.RoutePrefix = "swagger";
            });
        }

        // Redirecionamento para HTTPS opcional (ativar apenas se houver binding HTTPS no IIS)
        var forceHttps = builder.Configuration.GetValue<bool>("ForceHttps", false);
        if (!app.Environment.IsDevelopment() && forceHttps)
        {
            app.UseHttpsRedirection();
        }
        // Servir index.html por padrão no root
        app.UseDefaultFiles(new DefaultFilesOptions
        {
            DefaultFileNames = new List<string> { "index.html" }
        });
        app.UseStaticFiles();
        app.UseCors("AllowAll");
        app.UseRateLimiter();
        
        app.UseAuthentication();
        app.UseMiddleware<ControleViagensAPI.Middleware.TenantValidationMiddleware>();
        app.UseAuthorization();
        app.UseAuthMiddleware();

        app.MapControllers();

        // Fallback SPA: PathBase e prefixo /ControleViagens ja tratados pelo middleware acima quando necessario
        app.MapFallbackToFile("index.html");

        // Inicializar o banco de dados com dados de teste
        using (var scope = app.Services.CreateScope())
        {
            var services = scope.ServiceProvider;
            try
            {
                var logger = services.GetRequiredService<ILogger<Program>>();
                logger.LogInformation("Iniciando inicialização do banco de dados...");
                var context = services.GetRequiredService<ApplicationDbContext>();
                await InitializeDatabase(context, logger);
                logger.LogInformation("Banco de dados inicializado com sucesso!");
            }
            catch (Exception ex)
            {
                var logger = services.GetRequiredService<ILogger<Program>>();
                logger.LogError(ex, "Ocorreu um erro ao inicializar o banco de dados.");
            }
        }

        app.Run();

        /// <summary>
        /// Inicializa o banco de dados com dados de teste e configurações necessárias
        /// Cria tabelas, permissões, roles e usuários padrão se não existirem
        /// </summary>
        /// <param name="context">Contexto do Entity Framework para acesso ao banco</param>
        /// <param name="logger">Logger para registrar operações e erros</param>
        static async Task InitializeDatabase(ApplicationDbContext context, ILogger logger)
        {
            try
            {
                // ===== INICIALIZAÇÃO DE MIGRAÇÕES DO EF CORE =====
                logger.LogInformation("Garantindo migrações do banco de dados...");
                
                var historyTableExists = false;
                try
                {
                    using var command = context.Database.GetDbConnection().CreateCommand();
                    command.CommandText = "SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '__EFMigrationsHistory';";
                    if (command.Connection.State != System.Data.ConnectionState.Open)
                    {
                        await command.Connection.OpenAsync();
                    }
                    var result = await command.ExecuteScalarAsync();
                    historyTableExists = Convert.ToInt32(result) > 0;
                }
                catch (Exception ex)
                {
                    logger.LogWarning(ex, "Falha ao verificar tabela __EFMigrationsHistory. Assumindo que não existe.");
                }

                if (!historyTableExists)
                {
                    logger.LogInformation("Tabela __EFMigrationsHistory não encontrada. Configurando para banco de dados preexistente...");
                    
                    var usersTableExists = false;
                    try
                    {
                        using var command = context.Database.GetDbConnection().CreateCommand();
                        command.CommandText = "SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users';";
                        if (command.Connection.State != System.Data.ConnectionState.Open)
                        {
                            await command.Connection.OpenAsync();
                        }
                        var result = await command.ExecuteScalarAsync();
                        usersTableExists = Convert.ToInt32(result) > 0;
                    }
                    catch (Exception ex)
                    {
                        logger.LogWarning(ex, "Falha ao verificar tabela 'users'.");
                    }

                    if (usersTableExists)
                    {
                        logger.LogInformation("Banco de dados já existente com tabelas legadas. Marcando migração inicial como aplicada...");
                        
                        await context.Database.ExecuteSqlRawAsync(@"
                            CREATE TABLE IF NOT EXISTS `__EFMigrationsHistory` (
                                `MigrationId` varchar(150) NOT NULL,
                                `ProductVersion` varchar(32) NOT NULL,
                                PRIMARY KEY (`MigrationId`)
                            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");
                            
                        await context.Database.ExecuteSqlRawAsync(@"
                            INSERT IGNORE INTO `__EFMigrationsHistory` (`MigrationId`, `ProductVersion`) 
                            VALUES ('20260623205502_InitialCreate', '9.0.0');");
                    }
                }

                logger.LogInformation("Aplicando migrações EF Core...");
                try
                {
                    await context.Database.MigrateAsync();
                    logger.LogInformation("Migrações aplicadas com sucesso!");
                }
                catch (Exception migEx)
                {
                    logger.LogWarning(migEx, "Aviso ao aplicar migrações EF Core em banco legado; garantindo tabelas novas de forma idempotente.");
                }

                // Garantia idempotente da tabela EmployeeReimbursements (conta-corrente de reembolsos extras)
                await context.Database.ExecuteSqlRawAsync(@"
                    CREATE TABLE IF NOT EXISTS `EmployeeReimbursements` (
                        `Id` int NOT NULL AUTO_INCREMENT,
                        `EmployeeId` int NOT NULL,
                        `TravelId` int NULL,
                        `Date` datetime(6) NOT NULL,
                        `Amount` decimal(10,2) NOT NULL,
                        `Description` varchar(500) CHARACTER SET utf8mb4 NOT NULL,
                        `Status` varchar(20) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'pending',
                        `TenantId` char(36) COLLATE ascii_general_ci NOT NULL,
                        `CreatedAt` datetime(6) NOT NULL,
                        `UpdatedAt` datetime(6) NOT NULL,
                        CONSTRAINT `PK_EmployeeReimbursements` PRIMARY KEY (`Id`),
                        INDEX `IX_EmployeeReimbursements_Date` (`Date`),
                        INDEX `IX_EmployeeReimbursements_EmployeeId` (`EmployeeId`),
                        INDEX `IX_EmployeeReimbursements_Status` (`Status`),
                        INDEX `IX_EmployeeReimbursements_TenantId` (`TenantId`),
                        INDEX `IX_EmployeeReimbursements_TravelId` (`TravelId`),
                        CONSTRAINT `FK_EmployeeReimbursements_Employees_EmployeeId` FOREIGN KEY (`EmployeeId`) REFERENCES `Employees` (`Id`) ON DELETE CASCADE,
                        CONSTRAINT `FK_EmployeeReimbursements_Travels_TravelId` FOREIGN KEY (`TravelId`) REFERENCES `Travels` (`Id`) ON DELETE SET NULL
                    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");
                logger.LogInformation("Tabela EmployeeReimbursements verificada/garantida com sucesso.");

                // Limpeza de segurança: remover registros legados de RefreshTokens gravados indevidamente em AuditLogs
                try
                {
                    await context.Database.ExecuteSqlRawAsync(
                        "DELETE FROM `AuditLogs` WHERE LOWER(`TableName`) = 'refreshtokens';");
                    await context.Database.ExecuteSqlRawAsync(
                        "UPDATE `AuditLogs` SET `ChangesJson` = '{{\"redacted\":true}}' WHERE LOWER(`TableName`) = 'users' AND (`ChangesJson` LIKE '%\"Password\"%' OR `ChangesJson` LIKE '%\"PasswordResetToken\"%');");
                }
                catch (Exception cleanEx)
                {
                    logger.LogWarning(cleanEx, "Aviso ao limpar tokens legados de AuditLogs.");
                }

                // Não sobrescrever senhas existentes no startup; apenas garante role admin se banco estiver vazio
                var anyUsersExist = await context.Users.IgnoreQueryFilters().AnyAsync();
                if (!anyUsersExist)
                {
                    var adminRole = await context.Roles.FirstOrDefaultAsync(r => r.Name == "admin");
                    if (adminRole == null)
                    {
                        adminRole = new Role { Name = "admin", Description = "Administrador do sistema" };
                        context.Roles.Add(adminRole);
                        await context.SaveChangesAsync();
                    }
                    var initialAdminPwd = Environment.GetEnvironmentVariable("INITIAL_ADMIN_PASSWORD");
                    if (!string.IsNullOrWhiteSpace(initialAdminPwd))
                    {
                        context.Users.Add(new User
                        {
                            Username = "admin",
                            Email = "admin@example.com",
                            Password = BCrypt.Net.BCrypt.HashPassword(initialAdminPwd),
                            RoleId = adminRole.Id
                        });
                        await context.SaveChangesAsync();
                    }
                }

                // Verificar se já existem dados
                logger.LogInformation("Verificando se já existem usuários...");

                
                // Atualizar permissões existentes para corresponder aos controladores
                logger.LogInformation("Atualizando permissões existentes...");
                var existingPermissions = await context.Permissions.ToListAsync();
                var permissionUpdates = new Dictionary<string, string>
                {
                    // Normalizar nomes antigos (singular) para os corretos (plural) preservando sufixos _all/_own
                    { "employee:read_all", "employees:read_all" },
                    { "employee:read_own", "employees:read_own" },
                    { "employee:create", "employees:create" },
                    { "employee:update", "employees:update" },
                    { "employee:delete", "employees:delete" },
                    { "travel:read_all", "travels:read_all" },
                    { "travel:create", "travels:create" },
                    { "travel:update", "travels:update" },
                    { "travel:delete", "travels:delete" }
                };

                foreach (var permission in existingPermissions)
                {
                    if (permissionUpdates.ContainsKey(permission.Name))
                    {
                        permission.Name = permissionUpdates[permission.Name];
                        logger.LogInformation($"Atualizada permissão: {permission.Name}");
                    }
                }

                // Adicionar novas permissões se não existirem
                var newPermissions = new List<Permission>
                {
                    new Permission { Name = "users:view", Description = "Ver usuários" },
                    new Permission { Name = "users:create", Description = "Criar usuários" },
                    new Permission { Name = "users:edit", Description = "Editar usuários" },
                    new Permission { Name = "users:delete", Description = "Excluir usuários" },
                    // Veículos
                    new Permission { Name = "vehicles:read", Description = "Ver veículos" },
                    new Permission { Name = "vehicles:create", Description = "Criar veículos" },
                    new Permission { Name = "vehicles:update", Description = "Editar veículos" },
                    new Permission { Name = "vehicles:delete", Description = "Excluir veículos" },
                    // Relatórios, auditoria e SMTP
                    new Permission { Name = "reports:read", Description = "Gerar e visualizar relatórios" },
                    new Permission { Name = "reports:export", Description = "Exportar relatórios agregados" },
                    new Permission { Name = "audit:read", Description = "Consultar logs de auditoria" },
                    new Permission { Name = "audit:export", Description = "Exportar logs de auditoria" },
                    new Permission { Name = "config:smtp", Description = "Configurar servidor de e-mail (SMTP)" },
                    // Gerenciamento de Papéis e Permissões
                    new Permission { Name = "roles:read", Description = "Ver papéis de acesso" },
                    new Permission { Name = "roles:create", Description = "Criar papéis de acesso" },
                    new Permission { Name = "roles:update", Description = "Editar papéis de acesso" },
                    new Permission { Name = "roles:delete", Description = "Excluir papéis de acesso" },
                    new Permission { Name = "permissions:read", Description = "Ver permissões" },
                    new Permission { Name = "permissions:create", Description = "Criar permissões" },
                    new Permission { Name = "permissions:update", Description = "Editar permissões" },
                    new Permission { Name = "permissions:delete", Description = "Excluir permissões" },
                    // v1.0.1.8: permissões finas
                    new Permission { Name = "employees:read_all", Description = "Ver todos os funcionários (inclui dados bancários)" },
                    new Permission { Name = "employees:read_own", Description = "Ver o próprio cadastro de funcionário" },
                    new Permission { Name = "travels:approve", Description = "Aprovar e recusar viagens" },
                    new Permission { Name = "reimbursements:pay", Description = "Marcar reembolsos como pagos" }
                };

                foreach (var newPerm in newPermissions)
                {
                    if (!existingPermissions.Any(p => p.Name == newPerm.Name))
                    {
                        context.Permissions.Add(newPerm);
                        logger.LogInformation($"Adicionada nova permissão: {newPerm.Name}");
                    }
                }

                // Verificar e remover permissões duplicadas
                logger.LogInformation("Verificando permissões duplicadas...");
                var allPermissions = await context.Permissions.ToListAsync();
                var duplicatePermissions = allPermissions
                    .GroupBy(p => p.Name)
                    .Where(g => g.Count() > 1)
                    .SelectMany(g => g.Skip(1))
                    .ToList();

                if (duplicatePermissions.Any())
                {
                    logger.LogInformation($"Removendo {duplicatePermissions.Count} permissões duplicadas...");
                    context.Permissions.RemoveRange(duplicatePermissions);
                    await context.SaveChangesAsync();
                }

                await context.SaveChangesAsync();
                logger.LogInformation("Permissões atualizadas com sucesso!");

                // Garantir que o papel 'employee' exista e tenha permissões mínimas
                var employeeRoleExisting = await context.Roles.FirstOrDefaultAsync(r => r.Name == "employee");
                if (employeeRoleExisting == null)
                {
                    employeeRoleExisting = new Role { Name = "employee", Description = "Funcionário do sistema" };
                    context.Roles.Add(employeeRoleExisting);
                    await context.SaveChangesAsync();
                    logger.LogInformation($"Criado papel 'employee' com ID: {employeeRoleExisting.Id}");
                }

                // Verificar se a permissão dashboard:view existe
                var dashboardPerm = await context.Permissions.FirstOrDefaultAsync(p => p.Name == "dashboard:view");
                if (dashboardPerm == null)
                {
                    dashboardPerm = new Permission { Name = "dashboard:view", Description = "Visualizar dashboard" };
                    context.Permissions.Add(dashboardPerm);
                    await context.SaveChangesAsync();
                    logger.LogInformation($"Criada permissão 'dashboard:view' com ID: {dashboardPerm.Id}");
                }

                var requiredEmployeePerms = await context.Permissions
                    .Where(p => p.Name == "employees:read" || p.Name == "employees:read_own" || p.Name == "travels:read_own" || p.Name == "dashboard:view" || p.Name == "reports:read")
                    .ToListAsync();

                logger.LogInformation($"Permissões encontradas para employee: {string.Join(", ", requiredEmployeePerms.Select(p => p.Name))}");

                foreach (var perm in requiredEmployeePerms)
                {
                    var exists = await context.RolePermissions.AnyAsync(rp => rp.RoleId == employeeRoleExisting.Id && rp.PermissionId == perm.Id);
                    if (!exists)
                    {
                        context.RolePermissions.Add(new RolePermission { RoleId = employeeRoleExisting.Id, PermissionId = perm.Id });
                        logger.LogInformation($"Associada permissão '{perm.Name}' ao papel 'employee'.");
                    }
                    else
                    {
                        logger.LogInformation($"Permissão '{perm.Name}' já existe para o papel 'employee'.");
                    }
                }
                await context.SaveChangesAsync();

                // Garantir que o papel admin possua permissões de veículos
                try
                {
                    var admin = await context.Roles.FirstOrDefaultAsync(r => r.Name == "admin");
                    if (admin != null)
                    {
                        var vehiclePerms = await context.Permissions
                            .Where(p => p.Name == "vehicles:read" || p.Name == "vehicles:create" || p.Name == "vehicles:update" || p.Name == "vehicles:delete")
                            .ToListAsync();
                        foreach (var vp in vehiclePerms)
                        {
                            var exists = await context.RolePermissions.AnyAsync(rp => rp.RoleId == admin.Id && rp.PermissionId == vp.Id);
                            if (!exists)
                            {
                                context.RolePermissions.Add(new RolePermission { RoleId = admin.Id, PermissionId = vp.Id });
                            }
                        }
                        await context.SaveChangesAsync();
                    }
                }
                catch (Exception ex)
                {
                    logger.LogWarning(ex, "Falha ao garantir permissões de veículos para admin.");
                }

                if (!context.Users.Any())
                {
                    logger.LogInformation("Nenhum usuário encontrado. Criando dados iniciais...");

                    // Criar papel de administrador
                    logger.LogInformation("Criando papel de administrador...");
                    var adminRole = new Role
                    {
                        Name = "admin",
                        Description = "Administrador do sistema"
                    };
                    context.Roles.Add(adminRole);
                    context.SaveChanges();
                    logger.LogInformation($"Papel de administrador criado com ID: {adminRole.Id}");

                    // Criar permissões básicas
                    logger.LogInformation("Criando permissões básicas...");
                    var permissions = new List<Permission>
            {
                // Permissões de usuários
                new Permission { Name = "user:manage", Description = "Gerenciar usuários" },
                new Permission { Name = "users:view", Description = "Ver usuários" },
                new Permission { Name = "users:create", Description = "Criar usuários" },
                new Permission { Name = "users:edit", Description = "Editar usuários" },
                new Permission { Name = "users:delete", Description = "Excluir usuários" },
                
                // Permissões de funcionários
                new Permission { Name = "employees:read", Description = "Ver funcionários" },
                new Permission { Name = "employees:read_own", Description = "Ver apenas o próprio cadastro de funcionário" },
                new Permission { Name = "employees:read_all", Description = "Ver todos os funcionários" },
                new Permission { Name = "employees:create", Description = "Criar funcionários" },
                new Permission { Name = "employees:update", Description = "Editar funcionários" },
                new Permission { Name = "employees:delete", Description = "Excluir funcionários" },
                
                // Permissões de viagens
                new Permission { Name = "travels:read_all", Description = "Ver todas as viagens do sistema" },
                new Permission { Name = "travels:read_own", Description = "Ver apenas viagens do funcionário associado" },
                new Permission { Name = "travels:create", Description = "Criar novas viagens" },
                new Permission { Name = "travels:update", Description = "Editar viagens existentes" },
                new Permission { Name = "travels:delete", Description = "Excluir viagens do sistema" },
                new Permission { Name = "travels:approve", Description = "Aprovar e recusar viagens" },
                new Permission { Name = "reimbursements:pay", Description = "Marcar reembolsos como pagos" },
                new Permission { Name = "dashboard:view", Description = "Visualizar dashboard" },
                
                // Permissões de configuração
                new Permission { Name = "config:read", Description = "Ver configurações" },
                new Permission { Name = "config:update", Description = "Atualizar configurações" },
                
                // Permissões de papéis
                new Permission { Name = "role:manage", Description = "Gerenciar papéis e permissões" },
                new Permission { Name = "roles:read", Description = "Ver papéis de acesso" },
                new Permission { Name = "roles:create", Description = "Criar papéis de acesso" },
                new Permission { Name = "roles:update", Description = "Editar papéis de acesso" },
                new Permission { Name = "roles:delete", Description = "Excluir papéis de acesso" },
                new Permission { Name = "permissions:read", Description = "Ver permissões" },
                new Permission { Name = "permissions:create", Description = "Criar permissões" },
                new Permission { Name = "permissions:update", Description = "Editar permissões" },
                new Permission { Name = "permissions:delete", Description = "Excluir permissões" },
                
                // Permissão de acesso root
                new Permission { Name = "root:access", Description = "Acesso total ao sistema (root)" },

                // Relatórios, auditoria e configuração avançada
                new Permission { Name = "reports:read", Description = "Gerar e visualizar relatórios" },
                new Permission { Name = "reports:export", Description = "Exportar relatórios agregados" },
                new Permission { Name = "audit:read", Description = "Consultar logs de auditoria" },
                new Permission { Name = "audit:export", Description = "Exportar logs de auditoria" },
                new Permission { Name = "config:smtp", Description = "Configurar servidor de e-mail (SMTP)" },
                new Permission { Name = "vehicles:read", Description = "Ver veículos" },
                new Permission { Name = "vehicles:create", Description = "Criar veículos" },
                new Permission { Name = "vehicles:update", Description = "Editar veículos" },
                new Permission { Name = "vehicles:delete", Description = "Excluir veículos" }
            };
                    context.Permissions.AddRange(permissions);
                    context.SaveChanges();
                    logger.LogInformation($"Criadas {permissions.Count} permissões básicas.");

                    // Associar todas as permissões ao papel de administrador
                    logger.LogInformation("Associando permissões ao papel de administrador...");
                    foreach (var permission in permissions)
                    {
                        context.RolePermissions.Add(new RolePermission
                        {
                            RoleId = adminRole.Id,
                            PermissionId = permission.Id
                        });
                    }
                    context.SaveChanges();
                    logger.LogInformation("Permissões associadas ao papel de administrador.");

                    // Criar usuário administrador
                    logger.LogInformation("Criando usuário administrador...");
                    var adminUser = new User
                    {
                        Username = "admin",
                        Email = "admin@example.com",
                        Password = BCrypt.Net.BCrypt.HashPassword("admin123"),
                        RoleId = adminRole.Id
                    };
                    context.Users.Add(adminUser);
                    context.SaveChanges();
                    logger.LogInformation($"Usuário administrador criado com ID: {adminUser.Id}");

                    // Criar papel de funcionário
                    logger.LogInformation("Criando papel de funcionário...");
                    var employeeRole = new Role
                    {
                        Name = "employee",
                        Description = "Funcionário do sistema"
                    };
                    context.Roles.Add(employeeRole);
                    context.SaveChanges();
                    logger.LogInformation($"Papel de funcionário criado com ID: {employeeRole.Id}");

                    // Criar papel de gerente
                    logger.LogInformation("Criando papel de gerente...");
                    var managerRole = new Role
                    {
                        Name = "manager",
                        Description = "Gerente do sistema"
                    };
                    context.Roles.Add(managerRole);
                    context.SaveChanges();
                    logger.LogInformation($"Papel de gerente criado com ID: {managerRole.Id}");

                    // Associar permissões ao papel de funcionário
                    var employeePermissions = await context.Permissions
                        .Where(p => p.Name == "travels:read_own" || p.Name == "travels:create" || p.Name == "dashboard:view")
                        .ToListAsync();
                    
                    foreach (var permission in employeePermissions)
                    {
                        context.RolePermissions.Add(new RolePermission
                        {
                            RoleId = employeeRole.Id,
                            PermissionId = permission.Id
                        });
                    }
                    context.SaveChanges();
                    logger.LogInformation("Permissões associadas ao papel de funcionário.");

                    // Associar permissões ao papel de gerente (todas exceto gerenciamento de usuários/papéis e employees:read_all)
                    var managerPermissions = await context.Permissions
                        .Where(p => p.Name != "users:view" && p.Name != "users:create" && p.Name != "users:edit" && p.Name != "users:delete" && 
                                   p.Name != "role:manage" && p.Name != "user:manage" && p.Name != "root:access" &&
                                   p.Name != "employees:read_all")
                        .ToListAsync();
                    
                    foreach (var permission in managerPermissions)
                    {
                        context.RolePermissions.Add(new RolePermission
                        {
                            RoleId = managerRole.Id,
                            PermissionId = permission.Id
                        });
                    }
                    context.SaveChanges();
                    logger.LogInformation("Permissões associadas ao papel de gerente.");
                }
                else
                {
                    logger.LogInformation("Usuários já existem no banco de dados. Pulando inicialização.");
                }
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Erro durante a inicialização do banco de dados.");
                throw; // Re-lançar a exceção para ser tratada pelo chamador
            }
        }