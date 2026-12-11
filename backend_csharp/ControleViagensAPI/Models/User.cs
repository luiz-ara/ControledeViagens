using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace ControleViagensAPI.Models
{
    /// <summary>
    /// Modelo de entidade User - Representa um usuário do sistema
    /// 
    /// Esta classe define a estrutura de dados para usuários que podem acessar o sistema.
    /// Cada usuário possui credenciais de login, um papel (role) associado e pode estar
    /// vinculado a um funcionário específico.
    /// 
    /// Características principais:
    /// - Herda de BaseEntity para funcionalidades comuns (Id, TenantId, etc.)
    /// - Suporte a multi-tenancy através do TenantId
    /// - Relacionamento com Role para controle de permissões
    /// - Relacionamento opcional com Employee para usuários que são funcionários
    /// - Senha criptografada com BCrypt (não serializada em JSON)
    /// </summary>
    public class User : BaseEntity
    {
        /// <summary>
        /// Identificador único do usuário
        /// Sobrescreve o Id da BaseEntity para garantir auto-incremento
        /// </summary>
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public new int Id { get; set; }

        /// <summary>
        /// Nome de usuário para login
        /// Deve ser único no sistema e ter no máximo 100 caracteres
        /// </summary>
        [Required]
        [StringLength(100)]
        public string Username { get; set; } = string.Empty;

        /// <summary>
        /// Endereço de email do usuário
        /// Usado como identificador alternativo para login
        /// Deve ser único no sistema e ter no máximo 100 caracteres
        /// </summary>
        [Required]
        [StringLength(100)]
        public string Email { get; set; } = string.Empty;

        /// <summary>
        /// URL do logo personalizado do usuário
        /// Opcional - permite personalização visual por usuário
        /// Máximo de 255 caracteres
        /// </summary>
        [StringLength(255)]
        public string? LogoUrl { get; set; }

        /// <summary>
        /// Senha criptografada do usuário
        /// Armazenada usando BCrypt para segurança
        /// Não é serializada em respostas JSON por segurança
        /// </summary>
        [Required]
        [StringLength(255)]
        [JsonIgnore] // Nunca enviar senha em respostas JSON
        public string Password { get; set; } = string.Empty;

        /// <summary>
        /// ID do papel (role) associado ao usuário
        /// Define as permissões e acesso do usuário no sistema
        /// </summary>
        [Required]
        public int RoleId { get; set; }

        /// <summary>
        /// Navegação para o papel (role) do usuário
        /// Carregado automaticamente pelo Entity Framework
        /// </summary>
        [ForeignKey("RoleId")]
        public virtual Role Role { get; set; } = null!;

        /// <summary>
        /// Navegação para o funcionário associado (se aplicável)
        /// Nem todos os usuários precisam ser funcionários
        /// Relacionamento opcional (1:1)
        /// </summary>
        public virtual Employee Employee { get; set; } = null!;

        /// <summary>
        /// Data e hora de criação do usuário
        /// Definida automaticamente como UTC no momento da criação
        /// </summary>
        public new DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        /// <summary>
        /// Data e hora da última atualização do usuário
        /// Atualizada automaticamente quando o registro é modificado
        /// </summary>
        public new DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

        [StringLength(100)]
        public string? PasswordResetToken { get; set; }

        public DateTime? PasswordResetExpiresAt { get; set; }
    }
}