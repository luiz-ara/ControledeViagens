using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;
using System;
using System.Collections.Generic;
using System.IdentityModel.Tokens.Jwt;
using System.Linq;
using System.Security.Claims;
using System.Text;
using System.Threading.Tasks;
using ControleViagensAPI.Data;
using ControleViagensAPI.Models;

namespace ControleViagensAPI.Services
{
    /// <summary>
    /// Serviço de autenticação responsável por gerenciar login, registro e geração de tokens JWT
    /// 
    /// Este serviço fornece funcionalidades essenciais para autenticação de usuários:
    /// - Validação de credenciais (email/senha)
    /// - Criptografia de senhas com BCrypt
    /// - Geração de tokens JWT com claims de permissões
    /// - Registro de novos usuários com papel padrão
    /// - Carregamento de permissões baseadas no papel do usuário
    /// 
    /// Características de segurança:
    /// - Senhas são criptografadas com BCrypt (salt automático)
    /// - Tokens JWT incluem permissões específicas do usuário
    /// - Validação de usuários existentes antes do registro
    /// - Claims personalizados para controle de acesso granular
    /// </summary>
    public class AuthService
    {
        private readonly ApplicationDbContext _context;
        private readonly IConfiguration _configuration;

        /// <summary>
        /// Construtor do serviço de autenticação
        /// </summary>
        /// <param name="context">Contexto do Entity Framework para acesso ao banco</param>
        /// <param name="configuration">Configurações da aplicação (JWT, etc.)</param>
        public AuthService(ApplicationDbContext context, IConfiguration configuration)
        {
            _context = context;
            _configuration = configuration;
        }

        /// <summary>
        /// Realiza autenticação de usuário com email e senha
        /// 
        /// Processo de autenticação:
        /// 1. Busca usuário pelo email no banco de dados
        /// 2. Carrega role e permissões associadas
        /// 3. Verifica senha usando BCrypt
        /// 4. Gera token JWT com claims de permissões
        /// 
        /// </summary>
        /// <param name="email">Email do usuário para login</param>
        /// <param name="password">Senha em texto plano para verificação</param>
        /// <returns>Tupla com usuário autenticado e token JWT, ou (null, null) se falhar</returns>
        public async Task<(User? user, string? token)> Login(string email, string password)
        {
            // Buscar usuário com role e permissões carregadas
            var user = await _context.Users
                .Include(u => u.Role)
                .ThenInclude(r => r.RolePermissions)
                .ThenInclude(rp => rp.Permission)
                .FirstOrDefaultAsync(u => u.Email == email);

            // Verificar se usuário existe
            if (user == null)
            {
                return (null, null);
            }

            // Verificar senha usando BCrypt (comparação segura com hash)
            if (!BCrypt.Net.BCrypt.Verify(password, user.Password))
            {
                return (null, null);
            }

            // Gerar token JWT com permissões do usuário
            var token = GenerateJwtToken(user);

            return (user, token);
        }

        public async Task<(User? user, string? token)> Register(string username, string email, string password)
    {
            // Verificar se o usuário já existe
            var existingUser = await _context.Users
                .FirstOrDefaultAsync(u => u.Email == email || u.Username == username);

            if (existingUser != null)
            {
                return (null, null);
            }

            // Buscar o papel "employee" padrão
            var employeeRole = await _context.Roles
                .FirstOrDefaultAsync(r => r.Name == "employee");

            if (employeeRole == null)
            {
                // Criar o papel "employee" se não existir
                employeeRole = new Role
                {
                    Name = "employee",
                    Description = "Funcionário padrão"
                };

                _context.Roles.Add(employeeRole);
                await _context.SaveChangesAsync();
            }

            // Criar o novo usuário
            var hashedPassword = BCrypt.Net.BCrypt.HashPassword(password);

            var user = new User
            {
                Username = username,
                Email = email,
                Password = hashedPassword,
                RoleId = employeeRole.Id
            };

            _context.Users.Add(user);
            await _context.SaveChangesAsync();

            // Carregar o papel e permissões para o novo usuário
            await _context.Entry(user)
                .Reference(u => u.Role)
                .LoadAsync();

            await _context.Entry(user.Role)
                .Collection(r => r.RolePermissions)
                .LoadAsync();

            foreach (var rolePermission in user.Role.RolePermissions)
            {
                await _context.Entry(rolePermission)
                    .Reference(rp => rp.Permission)
                    .LoadAsync();
            }

            // Gerar token JWT
            var token = GenerateJwtToken(user);

            return (user, token);
        }

        private string GenerateJwtToken(User user)
        {
            var jwtSettings = _configuration.GetSection("JwtSettings");
            var secretStr = jwtSettings["Secret"] ?? jwtSettings["SecretKey"];
            if (string.IsNullOrWhiteSpace(secretStr) || secretStr.Length < 32)
            {
                throw new InvalidOperationException("JwtSettings:Secret não configurado ou inseguro (mínimo 32 caracteres).");
            }
            var key = Encoding.UTF8.GetBytes(secretStr);
            var expiryHours = int.Parse(jwtSettings["ExpiryHours"] ?? "24");

            // Obter as permissões do usuário
            var permissions = user.Role.RolePermissions
                .Select(rp => rp.Permission.Name)
                .ToList();

            var tokenHandler = new JwtSecurityTokenHandler();
            var tokenDescriptor = new SecurityTokenDescriptor
            {
                Subject = new ClaimsIdentity(new[]
                {
                    new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
                    new Claim(ClaimTypes.Name, user.Username),
                    new Claim(ClaimTypes.Email, user.Email),
                    new Claim(ClaimTypes.Role, user.Role.Name),
                    new Claim("tenantId", user.TenantId.ToString()) // Adicionar tenantId
                }),
                Expires = DateTime.UtcNow.AddHours(expiryHours),
                SigningCredentials = new SigningCredentials(
                    new SymmetricSecurityKey(key),
                    SecurityAlgorithms.HmacSha256Signature)
            };

            // Adicionar as permissões como claims
            foreach (var permission in permissions)
            {
                tokenDescriptor.Subject.AddClaim(new Claim("permission", permission));
            }

            var token = tokenHandler.CreateToken(tokenDescriptor);
            return tokenHandler.WriteToken(token);
        }
    }
}