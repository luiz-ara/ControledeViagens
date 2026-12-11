using System.ComponentModel.DataAnnotations;

namespace ControleViagensAPI.Models.DTOs
{
    public class EmployeeCreateDTO
    {
        [Required]
        [StringLength(100)]
        public string Name { get; set; } = string.Empty;

        [Required]
        [StringLength(20)]
        public string Document { get; set; } = string.Empty;

        [Required]
        [StringLength(100)]
        public string BankName { get; set; } = string.Empty;

        [Required]
        [StringLength(20)]
        public string BankAgency { get; set; } = string.Empty;

        [Required]
        [StringLength(20)]
        public string BankAccount { get; set; } = string.Empty;

        [Required]
        [StringLength(100)]
        public string BankPixKey { get; set; } = string.Empty;

        [Required]
        public int UserId { get; set; }

        public bool IsActive { get; set; } = true;

        public bool IsSupervisor { get; set; } = false;
    }
}
