using System;
using System.ComponentModel.DataAnnotations;

namespace ControleViagensAPI.Models
{
    public class Expense : BaseEntity
    {
        [Required]
        public string Description { get; set; } = string.Empty;
        
        [Required]
        public decimal Value { get; set; }
        
        [Required]
        public DateTime Date { get; set; }
        
        public string Category { get; set; } = string.Empty;
        
        public string Receipt { get; set; } = string.Empty; // URL ou caminho para o comprovante

        public int CreatedByUserId { get; set; }
    }
}