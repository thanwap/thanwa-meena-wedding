using System.Text;
using Microsoft.EntityFrameworkCore;
using WeddingApi.Data;
using WeddingApi.Dtos;
using WeddingApi.Entities;

namespace WeddingApi.Services;

public class SeatingService : ISeatingService
{
    private readonly AppDbContext _db;

    public SeatingService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<SeatingOverviewDto> GetOverviewAsync()
    {
        var tables = await _db.WeddingTables
            .Include(t => t.Zone)
            .Include(t => t.Guests)
                .ThenInclude(g => g.Rsvp)
            .OrderBy(t => t.Id)
            .ToListAsync();

        var unassigned = await _db.Guests
            .Include(g => g.Rsvp)
            .Where(g => g.TableId == null)
            .OrderBy(g => g.RsvpId)
            .ThenBy(g => g.SortOrder)
            .ToListAsync();

        var elements = await _db.FloorElements.OrderBy(e => e.Id).ToListAsync();

        var zones = await _db.Zones
            .OrderBy(z => z.Name)
            .Select(z => new ZoneDto(z.Id, z.Name, z.Directions, z.Tables.Count))
            .ToListAsync();

        return new SeatingOverviewDto(
            tables.Select(ToTableDto).ToList(),
            unassigned.Select(ToGuestDto).ToList(),
            elements.Select(ToElementDto).ToList(),
            zones);
    }

    public async Task<WeddingTableDto> CreateTableAsync(WeddingTableCreateRequest request)
    {
        var now = DateTime.UtcNow;
        var table = new WeddingTable
        {
            Name = request.Name.Trim(),
            Capacity = request.Capacity,
            Shape = request.Shape,
            PositionX = 100,
            PositionY = 100,
            CreatedAt = now,
            UpdatedAt = now
        };

        _db.WeddingTables.Add(table);
        await _db.SaveChangesAsync();
        return ToTableDto(table);
    }

    public async Task<WeddingTableDto?> UpdateTableAsync(int id, WeddingTableUpdateRequest request)
    {
        var table = await _db.WeddingTables
            .Include(t => t.Zone)
            .Include(t => t.Guests)
                .ThenInclude(g => g.Rsvp)
            .FirstOrDefaultAsync(t => t.Id == id);
        if (table is null) return null;

        if (request.ZoneId == 0)
        {
            table.Zone = null;
            table.ZoneId = null;
        }
        else if (request.ZoneId is int zoneId)
        {
            table.Zone = await FindZoneAsync(zoneId);
            table.ZoneId = zoneId;
        }
        if (request.Name is not null) table.Name = request.Name.Trim();
        if (request.Capacity.HasValue) table.Capacity = request.Capacity.Value;
        if (request.Shape is not null) table.Shape = request.Shape;
        table.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return ToTableDto(table);
    }

    public async Task<bool> UpdateTablePositionAsync(int id, WeddingTablePositionRequest request)
    {
        var table = await _db.WeddingTables.FirstOrDefaultAsync(t => t.Id == id);
        if (table is null) return false;

        table.PositionX = request.PositionX;
        table.PositionY = request.PositionY;
        table.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<bool> DeleteTableAsync(int id)
    {
        var table = await _db.WeddingTables
            .Include(t => t.Guests)
            .FirstOrDefaultAsync(t => t.Id == id);
        if (table is null) return false;

        var affectedRsvpIds = table.Guests.Select(g => g.RsvpId).Distinct().ToList();

        _db.WeddingTables.Remove(table);
        await _db.SaveChangesAsync();

        foreach (var rsvpId in affectedRsvpIds)
            await SyncRsvpStatusAsync(rsvpId);

        return true;
    }

    public async Task<int> BulkSetZoneAsync(TableBulkZoneRequest request)
    {
        if (request.ZoneId is int zoneId) await FindZoneAsync(zoneId);

        var ids = request.TableIds.Distinct().ToList();
        var tables = await _db.WeddingTables.Where(t => ids.Contains(t.Id)).ToListAsync();
        if (tables.Count != ids.Count)
            throw new ArgumentException("Some tables were not found.");

        var now = DateTime.UtcNow;
        foreach (var t in tables)
        {
            t.ZoneId = request.ZoneId;
            t.UpdatedAt = now;
        }
        await _db.SaveChangesAsync();
        return tables.Count;
    }

    private async Task<Zone> FindZoneAsync(int id) =>
        await _db.Zones.FirstOrDefaultAsync(z => z.Id == id)
            ?? throw new ArgumentException($"Zone {id} not found.");

    public async Task<FloorElementDto> CreateElementAsync(FloorElementCreateRequest request)
    {
        var now = DateTime.UtcNow;
        var element = new FloorElement
        {
            Label = request.Label.Trim(),
            Shape = request.Shape,
            Width = request.Width,
            Height = request.Height,
            PositionX = Math.Max(0, request.PositionX ?? 100),
            PositionY = Math.Max(0, request.PositionY ?? 100),
            Rotation = request.Shape == "rectangle" ? NormalizeRotation(request.Rotation ?? 0) : 0,
            CreatedAt = now,
            UpdatedAt = now
        };

        _db.FloorElements.Add(element);
        await _db.SaveChangesAsync();
        return ToElementDto(element);
    }

    public async Task<FloorElementDto?> UpdateElementAsync(int id, FloorElementUpdateRequest request)
    {
        var element = await _db.FloorElements.FirstOrDefaultAsync(e => e.Id == id);
        if (element is null) return null;

        if (request.Label is not null) element.Label = request.Label.Trim();
        if (request.Shape is not null) element.Shape = request.Shape;
        if (request.Width.HasValue) element.Width = request.Width.Value;
        if (request.Height.HasValue) element.Height = request.Height.Value;
        if (request.Rotation.HasValue) element.Rotation = NormalizeRotation(request.Rotation.Value);
        // Only rectangles turn; a circle keeps its footprint
        if (element.Shape != "rectangle") element.Rotation = 0;
        element.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return ToElementDto(element);
    }

    public async Task<bool> UpdateElementPositionAsync(int id, WeddingTablePositionRequest request)
    {
        var element = await _db.FloorElements.FirstOrDefaultAsync(e => e.Id == id);
        if (element is null) return false;

        element.PositionX = request.PositionX;
        element.PositionY = request.PositionY;
        element.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<bool> DeleteElementAsync(int id)
    {
        var element = await _db.FloorElements.FirstOrDefaultAsync(e => e.Id == id);
        if (element is null) return false;

        _db.FloorElements.Remove(element);
        await _db.SaveChangesAsync();
        return true;
    }

    public async Task<List<GuestDto>> GenerateGuestsForRsvpAsync(int rsvpId)
    {
        var rsvp = await _db.Rsvps
            .Include(r => r.Guests)
            .FirstOrDefaultAsync(r => r.Id == rsvpId);

        if (rsvp is null)
            throw new ArgumentException($"RSVP {rsvpId} not found.");

        if (!rsvp.Attending)
            throw new InvalidOperationException("Cannot generate guests for a non-attending RSVP.");

        // Idempotent: if guests already exist, return them
        if (rsvp.Guests.Count > 0)
            return rsvp.Guests.OrderBy(g => g.SortOrder).Select(ToGuestDto).ToList();

        var now = DateTime.UtcNow;
        var guests = new List<Guest>();

        for (var i = 0; i < rsvp.GuestCount; i++)
        {
            var name = i == 0
                ? rsvp.Name
                : $"{rsvp.Name} (ผู้ติดตามคนที่ {i})";

            guests.Add(new Guest
            {
                RsvpId = rsvp.Id,
                Name = name,
                SortOrder = i + 1,
                CreatedAt = now,
                UpdatedAt = now
            });
        }

        _db.Guests.AddRange(guests);
        await _db.SaveChangesAsync();

        // Re-load to get the Rsvp nav property for DTO mapping
        foreach (var g in guests) g.Rsvp = rsvp;
        return guests.Select(ToGuestDto).ToList();
    }

    public async Task<List<GuestDto>> GenerateAllGuestsAsync()
    {
        var rsvps = await _db.Rsvps
            .Include(r => r.Guests)
            .Where(r => r.Attending)
            .ToListAsync();

        var newGuests = new List<Guest>();
        foreach (var rsvp in rsvps)
        {
            if (rsvp.Guests.Count > 0) continue; // already generated

            var now = DateTime.UtcNow;
            for (var i = 0; i < rsvp.GuestCount; i++)
            {
                var name = i == 0
                    ? rsvp.Name
                    : $"{rsvp.Name} (ผู้ติดตามคนที่ {i})";

                var guest = new Guest
                {
                    RsvpId = rsvp.Id,
                    Name = name,
                    SortOrder = i + 1,
                    CreatedAt = now,
                    UpdatedAt = now
                };
                _db.Guests.Add(guest);
                guest.Rsvp = rsvp;
                newGuests.Add(guest);
            }
        }

        await _db.SaveChangesAsync();
        // Map to DTOs after SaveChanges so IDs are populated
        return newGuests.Select(ToGuestDto).ToList();
    }

    public async Task<GuestDto?> UpdateGuestAsync(int id, GuestUpdateRequest request)
    {
        var guest = await _db.Guests
            .Include(g => g.Rsvp)
            .FirstOrDefaultAsync(g => g.Id == id);
        if (guest is null) return null;

        if (request.Name is not null)
            guest.Name = request.Name.Trim();

        if (request.Label is not null)
            guest.Label = NormalizeLabel(request.Label);

        if (request.TableId.HasValue)
        {
            var table = await _db.WeddingTables
                .FirstOrDefaultAsync(t => t.Id == request.TableId.Value);

            if (table is null)
                throw new ArgumentException($"Table {request.TableId.Value} not found.");

            // Count the guests the seating chart shows: skip guests of soft-deleted
            // RSVPs (the Rsvps set applies the DeletedAt filter) and this guest itself.
            var seated = await _db.Guests.CountAsync(g =>
                g.TableId == table.Id
                && g.Id != guest.Id
                && _db.Rsvps.Any(r => r.Id == g.RsvpId));

            if (seated >= table.Capacity)
                throw new InvalidOperationException("Table is at full capacity.");

            guest.TableId = table.Id;
        }

        guest.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        await SyncRsvpStatusAsync(guest.RsvpId);

        return ToGuestDto(guest);
    }

    public async Task<bool> UnassignGuestAsync(int id)
    {
        var guest = await _db.Guests.FirstOrDefaultAsync(g => g.Id == id);
        if (guest is null) return false;

        guest.TableId = null;
        guest.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        await SyncRsvpStatusAsync(guest.RsvpId);

        return true;
    }

    public async Task DeleteGuestsByRsvpAsync(int rsvpId)
    {
        var guests = await _db.Guests.Where(g => g.RsvpId == rsvpId).ToListAsync();
        if (guests.Count > 0)
        {
            _db.Guests.RemoveRange(guests);
            await _db.SaveChangesAsync();
        }
    }

    public async Task<List<GuestDto>> RegenerateGuestsForRsvpAsync(int rsvpId)
    {
        var status = await _db.Rsvps.Where(r => r.Id == rsvpId).Select(r => r.Status).FirstOrDefaultAsync()
            ?? throw new ArgumentException($"RSVP {rsvpId} not found.");
        if (status == "cancelled")
            throw new InvalidOperationException("Cannot regenerate guests for a cancelled RSVP. Restore it first.");

        await DeleteGuestsByRsvpAsync(rsvpId);
        var guests = await GenerateGuestsForRsvpAsync(rsvpId);
        await SyncRsvpStatusAsync(rsvpId);
        return guests;
    }

    // confirmed = every guest of the party has a table. Cancelled is set by hand and kept.
    public async Task SyncRsvpStatusAsync(int rsvpId)
    {
        var rsvp = await _db.Rsvps
            .Include(r => r.Guests)
            .FirstOrDefaultAsync(r => r.Id == rsvpId);
        if (rsvp is null || rsvp.Status == "cancelled") return;

        var allSeated = rsvp.Guests.Count > 0 && rsvp.Guests.All(g => g.TableId != null);
        var newStatus = allSeated ? "confirmed" : "pending";
        if (rsvp.Status != newStatus)
        {
            rsvp.Status = newStatus;
            rsvp.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();
        }
    }

    public async Task<List<GuestSearchResponseDto>> SearchGuestsAsync(string name)
    {
        var trimmed = name.Trim();
        if (string.IsNullOrEmpty(trimmed))
            return [];

        var q = trimmed.ToLower();
        var tables = await FindTablesAsync(q);
        // A number asks for that table; it would also match every "… (ผู้ติดตามคนที่ 1)"
        var isTableNumber = TableNumber(TableKey(q)) == TableKey(q);
        var matches = await LiveGuests()
            .Where(g => !isTableNumber)
            .Where(g => g.Name.ToLower().Contains(q) || (g.Label != null && g.Label.ToLower().Contains(q)))
            .OrderBy(g => g.RsvpId)
            .ThenBy(g => g.SortOrder)
            .Select(g => new
            {
                Name = g.Label ?? g.Name,
                g.TableId,
                TableName = g.Table != null ? g.Table.Name : null,
                ZoneName = g.Table != null && g.Table.Zone != null ? g.Table.Zone.Name : null,
                ZoneDirections = g.Table != null && g.Table.Zone != null ? g.Table.Zone.Directions : null,
            })
            .ToListAsync();

        var tableIds = matches.Where(m => m.TableId != null).Select(m => m.TableId)
            .Concat(tables.Select(t => (int?)t.Id)).Distinct().ToList();
        var seated = await LiveGuests()
            .Where(g => tableIds.Contains(g.TableId))
            .OrderBy(g => g.RsvpId)
            .ThenBy(g => g.SortOrder)
            .Select(g => new { g.TableId, Name = g.Label ?? g.Name })
            .ToListAsync();
        var tableMates = seated.ToLookup(g => g.TableId, g => g.Name);

        return matches.Select(m => new GuestSearchResponseDto(
            m.Name,
            m.TableName is null
                ? null
                : new TableSearchResultDto(m.TableName, tableMates[m.TableId].ToList(), m.ZoneName, m.ZoneDirections)
        )).Concat(tables.Select(t => new GuestSearchResponseDto(
            null,
            new TableSearchResultDto(t.Name, tableMates[t.Id].ToList(), t.Zone?.Name, t.Zone?.Directions)
        ))).ToList();
    }

    /// <summary>
    /// Tables whose name contains the query, or whose leading number is the query
    /// ("5" finds "5. เพื่อนพ่อเจ้าบ่าว 2", not "15. …"), in number order.
    /// </summary>
    private async Task<List<WeddingTable>> FindTablesAsync(string query)
    {
        var key = TableKey(query);
        if (key.Length == 0) return [];

        var isNumber = TableNumber(key) == key;
        var tables = await _db.WeddingTables.AsNoTracking().Include(t => t.Zone).ToListAsync();
        return tables
            .Where(t => isNumber ? TableNumber(TableKey(t.Name)) == key : TableKey(t.Name).Contains(key))
            .OrderBy(t => int.TryParse(TableNumber(TableKey(t.Name)), out var n) ? n : int.MaxValue)
            .ThenBy(t => t.Name)
            .ToList();
    }

    /// <summary>Lower case, without spaces (typed unevenly in table names) or a leading "โต๊ะ".</summary>
    private static string TableKey(string text)
    {
        var key = string.Concat(text.ToLower().Where(c => !char.IsWhiteSpace(c)));
        return key.StartsWith("โต๊ะ", StringComparison.Ordinal) ? key["โต๊ะ".Length..] : key;
    }

    private static string TableNumber(string key) =>
        string.Concat(key.TakeWhile(char.IsAsciiDigit));

    /// <summary>
    /// Guests whose RSVP is not soft-deleted. The explicit Any() keeps ghosts out even where the
    /// query never touches the Rsvp navigation (counts, grouping).
    /// </summary>
    private IQueryable<Guest> LiveGuests() =>
        _db.Guests.Where(g => _db.Rsvps.Any(r => r.Id == g.RsvpId));

    /// <summary>Projection straight to the DTO: one SQL query, no tracked entities.</summary>
    private IQueryable<GuestListItemDto> ToListItems(IQueryable<Guest> guests) =>
        guests
            .OrderBy(g => g.RsvpId)
            .ThenBy(g => g.SortOrder)
            .ThenBy(g => g.Id)
            .Select(g => new GuestListItemDto(
                g.Id, g.RsvpId, g.TableId, g.Name, g.Label, g.SortOrder,
                g.Rsvp.Name, g.Rsvp.Status, g.Rsvp.Dietary,
                g.Table != null ? g.Table.Name : null,
                _db.Guests.Count(x => x.RsvpId == g.RsvpId),
                g.Table != null && g.Table.Zone != null ? g.Table.Zone.Name : null));

    /// <summary>Every live guest, unpaged. Used by the CSV export.</summary>
    public Task<List<GuestListItemDto>> ListGuestsAsync() =>
        ToListItems(LiveGuests()).ToListAsync();

    public async Task<GuestPageDto> ListGuestsPagedAsync(GuestListQuery query)
    {
        var page = Math.Max(1, query.Page);
        var pageSize = Math.Clamp(query.PageSize, 1, 100);

        var filtered = LiveGuests();
        var search = query.Search?.Trim().ToLower();
        if (!string.IsNullOrEmpty(search))
        {
            filtered = filtered.Where(g =>
                g.Name.ToLower().Contains(search)
                || (g.Label != null && g.Label.ToLower().Contains(search))
                || g.Rsvp.Name.ToLower().Contains(search));
        }
        if (query.Table == "unassigned")
            filtered = filtered.Where(g => g.TableId == null);
        else if (int.TryParse(query.Table, out var tableId))
            filtered = filtered.Where(g => g.TableId == tableId);

        var total = await filtered.CountAsync();
        var items = await ToListItems(filtered)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync();

        // One grouped count gives both the stats and the seats taken per table.
        var byTable = await LiveGuests()
            .GroupBy(g => g.TableId)
            .Select(grp => new { TableId = grp.Key, Count = grp.Count() })
            .ToListAsync();
        var seated = byTable.Where(x => x.TableId != null).ToDictionary(x => x.TableId!.Value, x => x.Count);
        var unassigned = byTable.FirstOrDefault(x => x.TableId == null)?.Count ?? 0;
        var seatedTotal = seated.Values.Sum();

        var tables = await _db.WeddingTables
            .OrderBy(t => t.Id)
            .Select(t => new { t.Id, t.Name, t.Capacity, ZoneName = t.Zone != null ? t.Zone.Name : null })
            .ToListAsync();

        return new GuestPageDto
        {
            Items = items,
            TotalCount = total,
            Page = page,
            PageSize = pageSize,
            Stats = new GuestStatsDto(seatedTotal + unassigned, seatedTotal, unassigned),
            Tables = tables
                .Select(t => new TableSeatsDto(t.Id, t.Name, t.Capacity, seated.GetValueOrDefault(t.Id), t.ZoneName))
                .ToList(),
        };
    }

    /// <summary>Parties a guest can be added to: attending, not cancelled, not deleted.</summary>
    public async Task<List<PartyDto>> ListPartiesAsync()
    {
        var parties = await _db.Rsvps
            .Where(r => r.Attending && r.Status != "cancelled")
            .Select(r => new PartyDto(r.Id, r.Name, r.Guests.Count))
            .ToListAsync();
        // Thai-aware sort in memory; the list is one row per RSVP.
        var thai = StringComparer.Create(new System.Globalization.CultureInfo("th-TH"), ignoreCase: true);
        return parties.OrderBy(p => p.RsvpName, thai).ToList();
    }

    public async Task<GuestDto> AddGuestAsync(GuestCreateRequest request)
    {
        var rsvp = await _db.Rsvps
            .Include(r => r.Guests)
            .FirstOrDefaultAsync(r => r.Id == request.RsvpId)
            ?? throw new ArgumentException($"RSVP {request.RsvpId} not found.");

        if (!rsvp.Attending || rsvp.Status == "cancelled")
            throw new InvalidOperationException("Cannot add a guest to a declined or cancelled RSVP.");

        var count = Math.Max(rsvp.GuestCount, rsvp.Guests.Count);
        if (count >= MaxPartySize)
            throw new InvalidOperationException($"A party can have at most {MaxPartySize} guests.");

        var now = DateTime.UtcNow;
        var guest = new Guest
        {
            RsvpId = rsvp.Id,
            Name = $"{rsvp.Name} (ผู้ติดตามคนที่ {count})",
            Label = request.Label is null ? null : NormalizeLabel(request.Label),
            SortOrder = rsvp.Guests.Count > 0 ? rsvp.Guests.Max(g => g.SortOrder) + 1 : 1,
            CreatedAt = now,
            UpdatedAt = now,
            Rsvp = rsvp,
        };
        _db.Guests.Add(guest);
        rsvp.GuestCount = count + 1;
        rsvp.UpdatedAt = now;
        await _db.SaveChangesAsync();

        await SyncRsvpStatusAsync(rsvp.Id);
        return ToGuestDto(guest);
    }

    public async Task<bool> DeleteGuestAsync(int id)
    {
        var guest = await _db.Guests
            .Include(g => g.Rsvp)
                .ThenInclude(r => r.Guests)
            .FirstOrDefaultAsync(g => g.Id == id);
        if (guest is null) return false;

        var rsvp = guest.Rsvp;
        if (rsvp.Guests.Count <= 1)
            throw new InvalidOperationException("This is the only guest of the RSVP. Delete the RSVP instead.");

        _db.Guests.Remove(guest);
        rsvp.GuestCount = rsvp.Guests.Count - 1;
        rsvp.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        await SyncRsvpStatusAsync(rsvp.Id);
        return true;
    }

    public async Task<int> BulkAssignAsync(GuestBulkAssignRequest request)
    {
        var ids = request.GuestIds.Distinct().ToList();
        var guests = await _db.Guests
            .Include(g => g.Rsvp)
            .Where(g => ids.Contains(g.Id))
            .ToListAsync();
        if (guests.Count != ids.Count)
            throw new ArgumentException("Some guests were not found.");

        if (request.TableId is int tableId)
        {
            var table = await _db.WeddingTables.FirstOrDefaultAsync(t => t.Id == tableId)
                ?? throw new ArgumentException($"Table {tableId} not found.");

            // Same rule as UpdateGuestAsync: count live guests already seated, minus the ones moving.
            var others = await _db.Guests.CountAsync(g =>
                g.TableId == table.Id
                && !ids.Contains(g.Id)
                && _db.Rsvps.Any(r => r.Id == g.RsvpId));
            if (others + guests.Count > table.Capacity)
                throw new InvalidOperationException(
                    $"Table \"{table.Name}\" has {table.Capacity - others} seat(s) left; {guests.Count} selected.");
        }

        var now = DateTime.UtcNow;
        foreach (var g in guests)
        {
            g.TableId = request.TableId;
            g.UpdatedAt = now;
        }
        await _db.SaveChangesAsync();

        foreach (var rsvpId in guests.Select(g => g.RsvpId).Distinct())
            await SyncRsvpStatusAsync(rsvpId);

        return guests.Count;
    }

    public async Task<string> ExportGuestsCsvAsync()
    {
        var guests = await ListGuestsAsync();
        var sb = new StringBuilder();
        sb.AppendLine("Name,Label,Party,Table,Zone,Status,Dietary");
        foreach (var g in guests)
        {
            sb.AppendLine(string.Join(",",
                CsvEscape(g.Name),
                CsvEscape(g.Label ?? ""),
                CsvEscape(g.RsvpName),
                CsvEscape(g.TableName ?? ""),
                CsvEscape(g.ZoneName ?? ""),
                g.RsvpStatus,
                CsvEscape(g.Dietary ?? "")));
        }
        return sb.ToString();
    }

    public const int MaxPartySize = 10;
    public const int MaxLabelLength = 100;

    private static string? NormalizeLabel(string label)
    {
        var trimmed = label.Trim();
        return trimmed.Length == 0 ? null : trimmed;
    }

    private static string CsvEscape(string value)
    {
        if (value.Contains(',') || value.Contains('"') || value.Contains('\n'))
            return $"\"{value.Replace("\"", "\"\"")}\"";
        return value;
    }

    private static WeddingTableDto ToTableDto(WeddingTable t) =>
        new(t.Id, t.Name, t.Capacity, t.Shape, t.PositionX, t.PositionY,
            // Grouped by party (owner, then companions), so a party sits together in the list.
            t.Guests.OrderBy(g => g.RsvpId).ThenBy(g => g.SortOrder).Select(ToGuestDto).ToList(),
            t.ZoneId, t.Zone?.Name);

    private static FloorElementDto ToElementDto(FloorElement e) =>
        new(e.Id, e.Label, e.Shape, e.PositionX, e.PositionY, e.Width, e.Height, e.Rotation);

    /// <summary>Whole degrees in 0–359 (e.g. -90 → 270, 450 → 90).</summary>
    public static double NormalizeRotation(double degrees) =>
        ((Math.Round(degrees) % 360) + 360) % 360;

    private static GuestDto ToGuestDto(Guest g) =>
        new(g.Id, g.RsvpId, g.TableId, g.Name, g.SortOrder, g.Rsvp.Name, g.Label, g.Rsvp.Side);
}
