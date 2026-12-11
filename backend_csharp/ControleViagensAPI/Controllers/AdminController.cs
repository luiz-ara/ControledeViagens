using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ControleViagensAPI.Attributes;

namespace ControleViagensAPI.Controllers
{
    /// <summary>
    /// Controller administrativo protegido. Endpoints de debug/teste foram removidos por segurança.
    /// </summary>
    [ApiController]
    [Route("api/admin")]
    [Authorize]
    [RequirePermission("root:access")]
    public class AdminController : ControllerBase
    {
        [HttpGet("health")]
        public IActionResult Health()
        {
            return Ok(new { status = "ok" });
        }
    }
}
