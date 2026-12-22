using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WeddingApi.Dtos;
using WeddingApi.Services;

namespace WeddingApi.Controllers;

[ApiController]
[Route("api/zones")]
[Authorize]
public class ZonesController : ControllerBase
{
    private readonly IZoneService _service;

    public ZonesController(IZoneService service)
    {
        _service = service;
    }

    [HttpGet]
    public async Task<IActionResult> List() => Ok(await _service.ListAsync());

    [HttpPost]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> Create([FromBody] ZoneRequest request)
    {
        try
        {
            return CreatedAtAction(nameof(List), await _service.CreateAsync(request));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> Update(int id, [FromBody] ZoneRequest request)
    {
        try
        {
            var zone = await _service.UpdateAsync(id, request);
            return zone is null ? NotFound(new { error = "Zone not found." }) : Ok(zone);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> Delete(int id) =>
        await _service.DeleteAsync(id) ? NoContent() : NotFound(new { error = "Zone not found." });
}
