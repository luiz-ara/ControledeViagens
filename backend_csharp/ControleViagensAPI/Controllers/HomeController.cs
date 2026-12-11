using Microsoft.AspNetCore.Mvc;

namespace ControleViagensAPI.Controllers
{
    [ApiController]
    [Route("api")]
    public class HomeController : ControllerBase
    {
        [HttpGet]
        public IActionResult Index()
        {
            return Ok(new { message = "API de Controle de Viagens - Acesse /swagger para a documentação da API" });
        }

        [HttpGet("info")]
        public IActionResult ApiInfo()
        {
            return Redirect("/swagger");
        }
    }
}