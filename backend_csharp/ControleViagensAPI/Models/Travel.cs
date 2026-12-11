using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json;

namespace ControleViagensAPI.Models
{
    public class Travel : BaseEntity
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public new int Id { get; set; }

        [Required]
        [StringLength(2000)]
        public string Destination { get; set; } = string.Empty;

        [StringLength(2000)]
        public string? Observations { get; set; }

        [Required]
        public DateTime StartDate { get; set; }

        public DateTime? EndDate { get; set; }

        [Required]
        [Column(TypeName = "decimal(10, 2)")]
        public decimal AdvanceAmount { get; set; }

        [Column(TypeName = "json")]
        public string Expenses { get; set; } = string.Empty; // Armazenado como JSON

        [Column(TypeName = "decimal(10, 2)")]
        public decimal TotalExpenses { get; set; }

        [Column(TypeName = "decimal(10, 2)")]
        public decimal Balance { get; set; }

        [StringLength(20)]
        public string Status { get; set; } = "pending";

        [Required]
        public int EmployeeId { get; set; }

        [ForeignKey("EmployeeId")]
        public virtual Employee? Employee { get; set; }

        // Veículo associado (opcional)
        public int? VehicleId { get; set; }

        [ForeignKey("VehicleId")]
        public virtual Vehicle? Vehicle { get; set; }

        // Métodos auxiliares para manipular o campo Expenses como JSON
        [NotMapped]
        public JsonElement[] ExpensesArray
        {
            get => string.IsNullOrEmpty(Expenses) 
                ? Array.Empty<JsonElement>() 
                : JsonSerializer.Deserialize<JsonElement[]>(Expenses) ?? Array.Empty<JsonElement>();
            set => Expenses = JsonSerializer.Serialize(value);
        }

        // Método para calcular o total de despesas e o saldo
        public void CalculateBalanceAndTotal()
        {
            if (string.IsNullOrEmpty(Expenses))
            {
                TotalExpenses = 0;
                Balance = AdvanceAmount;
                return;
            }

            var expenses = JsonSerializer.Deserialize<JsonElement[]>(Expenses) ?? Array.Empty<JsonElement>();
            decimal total = 0;

            foreach (var expense in expenses)
            {
                if (expense.TryGetProperty("amount", out JsonElement amountElement) && 
                    amountElement.TryGetDecimal(out decimal amount))
                {
                    total += amount;
                }
            }

            TotalExpenses = total;
            Balance = AdvanceAmount - total;
        }
    }
}