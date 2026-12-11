using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.Threading.Tasks;
using System.Linq;
using ControleViagensAPI.Data;
using ControleViagensAPI.Models;
using ControleViagensAPI.Attributes;

namespace ControleViagensAPI.Controllers
{
    [ApiController]
    [Route("api/vehicles")]
    [Authorize]
    public class VehiclesController : ControllerBase
    {
        private readonly ApplicationDbContext _context;

        public VehiclesController(ApplicationDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        [RequirePermission("vehicles:read")]
        public async Task<IActionResult> GetAll()
        {
            var vehicles = await _context.Vehicles.ToListAsync();
            return Ok(vehicles);
        }

        [HttpGet("{id}")]
        [RequirePermission("vehicles:read")]
        public async Task<IActionResult> Get(int id)
        {
            var v = await _context.Vehicles.FindAsync(id);
            if (v == null) return NotFound();
            return Ok(v);
        }

        [HttpPost]
        [RequirePermission("vehicles:create")]
        public async Task<IActionResult> Create([FromBody] Vehicle vehicle)
        {
            if (!ModelState.IsValid) return BadRequest(ModelState);
            _context.Vehicles.Add(vehicle);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(Get), new { id = vehicle.Id }, vehicle);
        }

        [HttpPut("{id}")]
        [RequirePermission("vehicles:update")]
        public async Task<IActionResult> Update(int id, [FromBody] Vehicle vehicle)
        {
            if (id != vehicle.Id) return BadRequest();
            var existing = await _context.Vehicles.FindAsync(id);
            if (existing == null) return NotFound();
            existing.Model = vehicle.Model;
            existing.Brand = vehicle.Brand;
            existing.Year = vehicle.Year;
            existing.Color = vehicle.Color;
            existing.Plate = vehicle.Plate;
            existing.IsActive = vehicle.IsActive;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpPatch("{id}/toggle-active")]
        [RequirePermission("vehicles:update")]
        public async Task<IActionResult> ToggleActive(int id)
        {
            var existing = await _context.Vehicles.FindAsync(id);
            if (existing == null) return NotFound();
            existing.IsActive = !existing.IsActive;
            await _context.SaveChangesAsync();
            return Ok(new { id = existing.Id, isActive = existing.IsActive });
        }

        [HttpDelete("{id}")]
        [RequirePermission("vehicles:delete")]
        public async Task<IActionResult> Delete(int id)
        {
            var existing = await _context.Vehicles.FindAsync(id);
            if (existing == null) return NotFound();
            _context.Vehicles.Remove(existing);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}


