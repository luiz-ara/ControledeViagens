using System;
using System.Collections.Generic;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using ControleViagensAPI.Data;
using ControleViagensAPI.Models;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace ControleViagensAPI.Services
{
    public class JwtSettings
    {
        public string Secret { get; set; } = string.Empty;
        public string SecretKey { get; set; } = string.Empty;
        public int AccessTokenMinutes { get; set; } = 30;
        public int ExpiryMinutes { get; set; } = 30;
        public int ExpiryHours { get; set; } = 0;
        public int RefreshTokenDays { get; set; } = 7;
    }

    public interface ITokenService
    {
        (string accessToken, RefreshToken refreshToken) GenerateTokens(User user, Guid tenantId);
    }

    public class TokenService : ITokenService
    {
        private readonly JwtSettings _settings;
        private readonly ApplicationDbContext _db;

        public TokenService(IOptions<JwtSettings> options, ApplicationDbContext db)
        {
            _settings = options.Value;
            _db = db;
        }

        public (string accessToken, RefreshToken refreshToken) GenerateTokens(User user, Guid tenantId)
        {
            var secretStr = !string.IsNullOrWhiteSpace(_settings.Secret) ? _settings.Secret : _settings.SecretKey;
            if (string.IsNullOrWhiteSpace(secretStr) || secretStr.Length < 32)
            {
                throw new InvalidOperationException("JwtSettings:Secret não configurado ou inseguro (mínimo 32 caracteres).");
            }
            var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secretStr));
            var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

            var claims = new List<Claim>
            {
                new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
                new Claim("tenantId", tenantId.ToString()),
                new Claim(ClaimTypes.Role, user.Role?.Name ?? "user"),
                new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
                new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
            };

            int expiryMinutes = 30;
            if (_settings.ExpiryMinutes > 0)
            {
                expiryMinutes = _settings.ExpiryMinutes;
            }
            else if (_settings.AccessTokenMinutes > 0)
            {
                expiryMinutes = _settings.AccessTokenMinutes;
            }
            else if (_settings.ExpiryHours > 0)
            {
                expiryMinutes = _settings.ExpiryHours * 60;
            }

            var token = new JwtSecurityToken(
                claims: claims,
                expires: DateTime.UtcNow.AddMinutes(expiryMinutes),
                signingCredentials: creds
            );

            var access = new JwtSecurityTokenHandler().WriteToken(token);

            var refresh = new RefreshToken
            {
                TenantId = tenantId,
                Token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(64)),
                ExpiresAt = DateTime.UtcNow.AddDays(_settings.RefreshTokenDays),
                UserId = user.Id
            };

            _db.RefreshTokens.Add(refresh);
            _db.SaveChanges();

            return (access, refresh);
        }
    }
}
