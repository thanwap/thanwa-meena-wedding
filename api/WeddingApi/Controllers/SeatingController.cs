using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WeddingApi.Dtos;
using WeddingApi.Services;

namespace WeddingApi.Controllers;

[ApiController]
[Route("api/seating")]
[Authorize]
public class SeatingController : ControllerBase
{
    private readonly ISeatingService _service;

    public SeatingController(ISeatingService service)
    {
        _service = service;
    }

    [HttpGet]
    public async Task<IActionResult> GetOverview()
    {
        var overview = await _service.GetOverviewAsync();
        return Ok(overview);
    }

    [HttpPost("tables")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> CreateTable([FromBody] WeddingTableCreateRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
            return BadRequest(new { error = "Name is required." });

        if (request.Capacity < 1)
            return BadRequest(new { error = "Capacity must be at least 1." });

        if (request.Shape is not ("circle" or "rectangle"))
            return BadRequest(new { error = "Shape must be 'circle' or 'rectangle'." });

        var table = await _service.CreateTableAsync(request);
        return CreatedAtAction(nameof(GetOverview), table);
    }

    [HttpPatch("tables/{id:int}")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> UpdateTable(int id, [FromBody] WeddingTableUpdateRequest request)
    {
        try
        {
            var table = await _service.UpdateTableAsync(id, request);
            return table is null ? NotFound() : Ok(table);
        }
        catch (ArgumentException ex)
        {
            return NotFound(new { error = ex.Message });
        }
    }

    [HttpPost("tables/bulk-zone")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> BulkSetZone([FromBody] TableBulkZoneRequest request)
    {
        if (request.TableIds is null || request.TableIds.Count == 0)
            return BadRequest(new { error = "Select at least one table." });
        try
        {
            return Ok(new { updated = await _service.BulkSetZoneAsync(request) });
        }
        catch (ArgumentException ex)
        {
            return NotFound(new { error = ex.Message });
        }
    }

    [HttpPatch("tables/{id:int}/position")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> UpdateTablePosition(int id, [FromBody] WeddingTablePositionRequest request)
    {
        var updated = await _service.UpdateTablePositionAsync(id, request);
        return updated ? NoContent() : NotFound();
    }

    [HttpDelete("tables/{id:int}")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> DeleteTable(int id)
    {
        var deleted = await _service.DeleteTableAsync(id);
        return deleted ? NoContent() : NotFound();
    }

    public const int MaxElementLabelLength = 100;
    public const double MinElementSize = 40;
    public const double MaxElementSize = 2000;

    /// <summary>Error message for bad element fields, or null. Null fields are not checked.</summary>
    private static string? ValidateElement(string? label, string? shape, double? width, double? height, bool create, double? rotation = null)
    {
        if (rotation.HasValue && !double.IsFinite(rotation.Value)) return "Rotation must be a number.";
        if (create || label is not null)
        {
            if (string.IsNullOrWhiteSpace(label)) return "Label is required.";
            if (label.Trim().Length > MaxElementLabelLength)
                return $"Label must be at most {MaxElementLabelLength} characters.";
        }
        if ((create || shape is not null) && shape is not ("circle" or "rectangle"))
            return "Shape must be 'circle' or 'rectangle'.";
        foreach (var size in new[] { width, height })
        {
            if (size.HasValue && (double.IsNaN(size.Value) || size < MinElementSize || size > MaxElementSize))
                return $"Width and height must be between {MinElementSize} and {MaxElementSize}.";
        }
        return null;
    }

    [HttpPost("elements")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> CreateElement([FromBody] FloorElementCreateRequest request)
    {
        var error = ValidateElement(request.Label, request.Shape, request.Width, request.Height, create: true, request.Rotation);
        if (error is not null) return BadRequest(new { error });

        var element = await _service.CreateElementAsync(request);
        return CreatedAtAction(nameof(GetOverview), element);
    }

    [HttpPatch("elements/{id:int}")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> UpdateElement(int id, [FromBody] FloorElementUpdateRequest request)
    {
        var error = ValidateElement(request.Label, request.Shape, request.Width, request.Height, create: false, request.Rotation);
        if (error is not null) return BadRequest(new { error });

        var element = await _service.UpdateElementAsync(id, request);
        return element is null ? NotFound() : Ok(element);
    }

    [HttpPatch("elements/{id:int}/position")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> UpdateElementPosition(int id, [FromBody] WeddingTablePositionRequest request)
    {
        var updated = await _service.UpdateElementPositionAsync(id, request);
        return updated ? NoContent() : NotFound();
    }

    [HttpDelete("elements/{id:int}")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> DeleteElement(int id)
    {
        var deleted = await _service.DeleteElementAsync(id);
        return deleted ? NoContent() : NotFound();
    }

    [HttpPost("guests/generate")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> GenerateGuests([FromBody] GuestGenerateRequest request)
    {
        try
        {
            var guests = await _service.GenerateGuestsForRsvpAsync(request.RsvpId);
            return Ok(guests);
        }
        catch (ArgumentException ex)
        {
            return NotFound(new { error = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    [HttpPost("guests/regenerate")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> RegenerateGuests([FromBody] GuestGenerateRequest request)
    {
        try
        {
            var guests = await _service.RegenerateGuestsForRsvpAsync(request.RsvpId);
            return Ok(guests);
        }
        catch (ArgumentException ex)
        {
            return NotFound(new { error = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    [HttpPost("guests/generate-all")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> GenerateAllGuests()
    {
        var guests = await _service.GenerateAllGuestsAsync();
        return Ok(guests);
    }

    /// <summary>One page of guests; table is "all", "unassigned" or a table id.</summary>
    [HttpGet("guests")]
    public async Task<IActionResult> ListGuests(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? search = null,
        [FromQuery] string? table = null) =>
        Ok(await _service.ListGuestsPagedAsync(new GuestListQuery(page, pageSize, search, table)));

    [HttpGet("guests/parties")]
    public async Task<IActionResult> ListParties() => Ok(await _service.ListPartiesAsync());

    [HttpGet("guests/export.csv")]
    public async Task<IActionResult> ExportGuestsCsv()
    {
        var csv = await _service.ExportGuestsCsvAsync();
        // BOM so Excel opens the Thai names as UTF-8.
        var bytes = System.Text.Encoding.UTF8.GetPreamble()
            .Concat(System.Text.Encoding.UTF8.GetBytes(csv)).ToArray();
        return File(bytes, "text/csv; charset=utf-8", "guests.csv");
    }

    [HttpPost("guests")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> AddGuest([FromBody] GuestCreateRequest request)
    {
        if (request.Label?.Trim().Length > SeatingService.MaxLabelLength)
            return BadRequest(new { error = $"Name must be at most {SeatingService.MaxLabelLength} characters." });
        try
        {
            var guest = await _service.AddGuestAsync(request);
            return Ok(guest);
        }
        catch (ArgumentException ex)
        {
            return NotFound(new { error = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    [HttpDelete("guests/{id:int}")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> DeleteGuest(int id)
    {
        try
        {
            return await _service.DeleteGuestAsync(id) ? NoContent() : NotFound();
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    [HttpPost("guests/bulk-assign")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> BulkAssign([FromBody] GuestBulkAssignRequest request)
    {
        if (request.GuestIds is null || request.GuestIds.Count == 0)
            return BadRequest(new { error = "Select at least one guest." });
        try
        {
            var moved = await _service.BulkAssignAsync(request);
            return Ok(new { moved });
        }
        catch (ArgumentException ex)
        {
            return NotFound(new { error = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    [HttpPatch("guests/{id:int}")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> UpdateGuest(int id, [FromBody] GuestUpdateRequest request)
    {
        if (request.Label?.Trim().Length > SeatingService.MaxLabelLength)
            return BadRequest(new { error = $"Name must be at most {SeatingService.MaxLabelLength} characters." });
        try
        {
            var guest = await _service.UpdateGuestAsync(id, request);
            return guest is null ? NotFound() : Ok(guest);
        }
        catch (ArgumentException ex)
        {
            return NotFound(new { error = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    [HttpPatch("guests/{id:int}/unassign")]
    [Authorize(Roles = "super_admin")]
    public async Task<IActionResult> UnassignGuest(int id)
    {
        var unassigned = await _service.UnassignGuestAsync(id);
        return unassigned ? NoContent() : NotFound();
    }
}
