using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WeddingApi.Dtos;
using WeddingApi.Services;

namespace WeddingApi.Controllers;

[ApiController]
[Route("api/settings")]
[Authorize]
public class SettingsController : ControllerBase
{
    private readonly ISettingsService _service;

    public SettingsController(ISettingsService service)
    {
        _service = service;
    }

    [HttpGet("side-colors")]
    public async Task<IActionResult> GetSideColors() => Ok(await _service.GetSideColorsAsync());

    [HttpPut("side-colors")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> UpdateSideColors([FromBody] SideColorsDto request)
    {
        if (!SettingsService.IsHexColor(request.Groom) || !SettingsService.IsHexColor(request.Bride))
            return BadRequest(new { error = "Colours must be in #rrggbb form." });

        return Ok(await _service.UpdateSideColorsAsync(request));
    }
}
