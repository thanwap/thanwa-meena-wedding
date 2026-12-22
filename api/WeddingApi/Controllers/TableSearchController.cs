using Microsoft.AspNetCore.Mvc;
using WeddingApi.Security;
using WeddingApi.Services;

namespace WeddingApi.Controllers;

[ApiController]
[Route("api/table")]
public class TableSearchController : ControllerBase
{
    private readonly ISeatingService _service;

    public TableSearchController(ISeatingService service)
    {
        _service = service;
    }

    [HttpGet("search")]
    [GuestRateLimit("table-search")]
    public async Task<IActionResult> Search([FromQuery] string? name)
    {
        // A single digit is a whole table number
        var query = name?.Trim() ?? "";
        if (query.Length < 2 && !query.Any(char.IsAsciiDigit))
            return BadRequest(new { error = "กรุณาพิมพ์ชื่ออย่างน้อย 2 ตัวอักษร" });

        var results = await _service.SearchGuestsAsync(query);
        return Ok(results);
    }
}
