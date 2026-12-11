using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ControleViagensAPI.Models
{
    public class Vehicle
    {
        [Key]
        [DatabaseGenerated(DatabaseGeneratedOption.Identity)]
        public int Id { get; set; }

        [Required]
        [StringLength(100)]
        public string Model { get; set; } = string.Empty;

        [Required]
        [StringLength(100)]
        public string Brand { get; set; } = string.Empty;

        [Required]
        public int Year { get; set; }

        [StringLength(50)]
        public string Color { get; set; } = string.Empty;

        [Required]
        [StringLength(20)]
        public string Plate { get; set; } = string.Empty;

        public bool IsActive { get; set; } = true;
    }
}


