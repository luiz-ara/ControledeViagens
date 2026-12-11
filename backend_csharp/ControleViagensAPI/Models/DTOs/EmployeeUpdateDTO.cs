using System.ComponentModel.DataAnnotations;

namespace ControleViagensAPI.Models.DTOs
{
    public class EmployeeUpdateDTO
    {
        [Required]
        public int Id { get; set; }

        [Required]
        [StringLength(100)]
        public string Name { get; set; } = string.Empty;

        [StringLength(20)]
        public string Document { get; set; } = string.Empty;

        [StringLength(100)]
        public string BankName { get; set; } = string.Empty;

        [StringLength(20)]
        public string BankAgency { get; set; } = string.Empty;

        [StringLength(20)]
        public string BankAccount { get; set; } = string.Empty;

        [StringLength(100)]
        public string BankPixKey { get; set; } = string.Empty;

        public int UserId { get; set; }

        public bool IsActive { get; set; } = true;

        public bool IsSupervisor { get; set; } = false;
    }
}
