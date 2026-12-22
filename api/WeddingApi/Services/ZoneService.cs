using Microsoft.EntityFrameworkCore;
using WeddingApi.Data;
using WeddingApi.Dtos;
using WeddingApi.Entities;

namespace WeddingApi.Services;

public class ZoneService : IZoneService
{
    public const int MaxNameLength = 50;
    public const int MaxDirectionsLength = 200;

    private readonly AppDbContext _db;

    public ZoneService(AppDbContext db)
    {
        _db = db;
    }

    public Task<List<ZoneDto>> ListAsync() =>
        _db.Zones
            .OrderBy(z => z.Name)
            .Select(z => new ZoneDto(z.Id, z.Name, z.Directions, z.Tables.Count))
            .ToListAsync();

    public async Task<ZoneDto> CreateAsync(ZoneRequest request)
    {
        var (name, directions) = await ValidateAsync(request, null);
        var now = DateTime.UtcNow;
        var zone = new Zone { Name = name, Directions = directions, CreatedAt = now, UpdatedAt = now };
        _db.Zones.Add(zone);
        await _db.SaveChangesAsync();
        return new ZoneDto(zone.Id, zone.Name, zone.Directions, 0);
    }

    public async Task<ZoneDto?> UpdateAsync(int id, ZoneRequest request)
    {
        var zone = await _db.Zones.FirstOrDefaultAsync(z => z.Id == id);
        if (zone is null) return null;

        (zone.Name, zone.Directions) = await ValidateAsync(request, id);
        zone.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return new ZoneDto(zone.Id, zone.Name, zone.Directions, await _db.WeddingTables.CountAsync(t => t.ZoneId == id));
    }

    /// <summary>The zone's tables stay, with no zone.</summary>
    public async Task<bool> DeleteAsync(int id)
    {
        // Tables are loaded so EF clears their ZoneId as well as the database's ON DELETE SET NULL
        var zone = await _db.Zones.Include(z => z.Tables).FirstOrDefaultAsync(z => z.Id == id);
        if (zone is null) return false;

        _db.Zones.Remove(zone);
        await _db.SaveChangesAsync();
        return true;
    }

    private async Task<(string Name, string? Directions)> ValidateAsync(ZoneRequest request, int? ownId)
    {
        var name = request.Name?.Trim() ?? "";
        var directions = request.Directions?.Trim() ?? "";
        if (name.Length == 0)
            throw new InvalidOperationException("Name is required.");
        if (name.Length > MaxNameLength)
            throw new InvalidOperationException($"Name must be at most {MaxNameLength} characters.");
        if (directions.Length > MaxDirectionsLength)
            throw new InvalidOperationException($"Directions must be at most {MaxDirectionsLength} characters.");

        var lower = name.ToLower();
        if (await _db.Zones.AnyAsync(z => z.Id != ownId && z.Name.ToLower() == lower))
            throw new InvalidOperationException($"A zone named \"{name}\" already exists.");

        return (name, directions.Length == 0 ? null : directions);
    }
}
