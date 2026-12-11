using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ControleViagensAPI.Models
{
    public class Configuration
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int Id { get; set; }

        [StringLength(100)]
        public string? CompanyName { get; set; }

        [StringLength(255)]
        public string? CompanyLogo { get; set; }

        // Caminho do logo usado no relatório PDF (opcional)
        [StringLength(255)]
        public string? ReportLogo { get; set; }

        [StringLength(50)]
        public string? PrimaryColor { get; set; }

        [StringLength(50)]
        public string? SecondaryColor { get; set; }

        [StringLength(255)]
        public string? CompanyAddress { get; set; }

        [StringLength(20)]
        public string? CompanyPhone { get; set; }

        [StringLength(100)]
        public string? CompanyEmail { get; set; }

        [StringLength(20)]
        public string? CompanyDocument { get; set; }

        [StringLength(200)]
        public string? ReportTitle { get; set; }

        // Timeout de logout automático em minutos (padrão: 1 minuto)
        public int? TimeoutMinutes { get; set; }

        public bool? SmtpEnabled { get; set; }

        [StringLength(255)]
        public string? SmtpHost { get; set; }

        public int? SmtpPort { get; set; }

        [StringLength(150)]
        public string? SmtpUser { get; set; }

        [StringLength(255)]
        public string? SmtpPassword { get; set; }

        [StringLength(150)]
        public string? SmtpFrom { get; set; }

        [StringLength(100)]
        public string? SmtpFromName { get; set; }

        /// <summary>none | ssl | tls</summary>
        [StringLength(10)]
        public string? SmtpSecurityMode { get; set; }

        public bool? TravelApprovalEnabled { get; set; }

        public DateTime CreatedAt { get; set; }
        public DateTime UpdatedAt { get; set; }
    }
}