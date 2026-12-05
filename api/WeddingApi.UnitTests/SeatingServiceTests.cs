using Microsoft.EntityFrameworkCore;
using WeddingApi.Data;
using WeddingApi.Dtos;
using WeddingApi.Entities;
using WeddingApi.Services;

namespace WeddingApi.UnitTests;

public class SeatingServiceTests
{
    private static AppDbContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private static Rsvp AddRsvp(AppDbContext db, string name, int guests, int? tableId, bool deleted = false)
    {
        var now = DateTime.UtcNow;
        var rsvp = new Rsvp
        {
            Name = name,
            Attending = true,
            GuestCount = guests,
            Status = "pending",
            CreatedAt = now,
            UpdatedAt = now,
            DeletedAt = deleted ? now : null,
        };
        for (var i = 0; i < guests; i++)
        {
            rsvp.Guests.Add(new Guest
            {
                Name = i == 0 ? name : $"{name} ({i})",
                SortOrder = i + 1,
                TableId = tableId,
                CreatedAt = now,
                UpdatedAt = now,
            });
        }
        db.Rsvps.Add(rsvp);
        return rsvp;
    }

    private static WeddingTable AddTable(AppDbContext db, int capacity)
    {
        var now = DateTime.UtcNow;
        var table = new WeddingTable { Name = "T", Capacity = capacity, CreatedAt = now, UpdatedAt = now };
        db.WeddingTables.Add(table);
        return table;
    }

    [Fact]
    public async Task UpdateGuestAsync_IgnoresGuestsOfDeletedRsvps_WhenCheckingCapacity()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 4);
        await db.SaveChangesAsync();

        AddRsvp(db, "Seated", guests: 2, tableId: table.Id);
        AddRsvp(db, "Ghost", guests: 2, tableId: table.Id, deleted: true);
        var newcomer = AddRsvp(db, "Newcomer", guests: 1, tableId: null);
        await db.SaveChangesAsync();

        var service = new SeatingService(db);
        var guestId = newcomer.Guests.Single().Id;

        var result = await service.UpdateGuestAsync(guestId, new GuestUpdateRequest(null, table.Id));

        Assert.NotNull(result);
        Assert.Equal(table.Id, result.TableId);
    }

    [Fact]
    public async Task UpdateGuestAsync_RejectsWhenLiveGuestsFillTable()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 2);
        await db.SaveChangesAsync();

        AddRsvp(db, "Seated", guests: 2, tableId: table.Id);
        var newcomer = AddRsvp(db, "Newcomer", guests: 1, tableId: null);
        await db.SaveChangesAsync();

        var service = new SeatingService(db);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.UpdateGuestAsync(newcomer.Guests.Single().Id, new GuestUpdateRequest(null, table.Id)));
    }

    [Fact]
    public async Task UpdateGuestAsync_GuestAlreadyAtFullTable_CanBeReassignedToSameTable()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 2);
        await db.SaveChangesAsync();

        var seated = AddRsvp(db, "Seated", guests: 2, tableId: table.Id);
        await db.SaveChangesAsync();

        var service = new SeatingService(db);
        var result = await service.UpdateGuestAsync(
            seated.Guests.First().Id, new GuestUpdateRequest("Renamed", table.Id));

        Assert.NotNull(result);
        Assert.Equal("Renamed", result.Name);
    }

    // ── Label (real name of a companion) ─────────────────────────────────────

    [Fact]
    public async Task UpdateGuestAsync_SetsLabel_WithoutChangingName()
    {
        using var db = CreateInMemoryDb();
        var rsvp = AddRsvp(db, "Joy", guests: 2, tableId: null);
        await db.SaveChangesAsync();
        var companion = rsvp.Guests.Single(g => g.SortOrder == 2);
        var service = new SeatingService(db);

        var result = await service.UpdateGuestAsync(companion.Id, new GuestUpdateRequest(null, null, "  พี่อ้อม "));

        Assert.NotNull(result);
        Assert.Equal("พี่อ้อม", result.Label);
        Assert.Equal("Joy (1)", result.Name);
    }

    [Fact]
    public async Task UpdateGuestAsync_EmptyLabel_ClearsIt()
    {
        using var db = CreateInMemoryDb();
        var rsvp = AddRsvp(db, "Joy", guests: 1, tableId: null);
        rsvp.Guests.Single().Label = "Old";
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var result = await service.UpdateGuestAsync(rsvp.Guests.Single().Id, new GuestUpdateRequest(null, null, ""));

        Assert.Null(result!.Label);
    }

    [Fact]
    public async Task SearchGuestsAsync_MatchesLabel_AndShowsLabelForTableMates()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 4);
        await db.SaveChangesAsync();
        var rsvp = AddRsvp(db, "Joy", guests: 2, tableId: table.Id);
        rsvp.Guests.Single(g => g.SortOrder == 2).Label = "พี่อ้อม";
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var results = await service.SearchGuestsAsync("อ้อม");

        var hit = Assert.Single(results);
        Assert.Equal("พี่อ้อม", hit.GuestName);
        Assert.Equal(["Joy", "พี่อ้อม"], hit.Table!.Guests);
    }

    // ── List ─────────────────────────────────────────────────────────────────

    [Fact]
    public async Task ListGuestsAsync_ReturnsLiveGuests_WithTableAndRsvpInfo()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 4);
        await db.SaveChangesAsync();
        var seated = AddRsvp(db, "Seated", guests: 1, tableId: table.Id);
        seated.Dietary = "No pork";
        AddRsvp(db, "Waiting", guests: 2, tableId: null);
        AddRsvp(db, "Ghost", guests: 1, tableId: table.Id, deleted: true);
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var list = await service.ListGuestsAsync();

        Assert.Equal(3, list.Count);
        Assert.DoesNotContain(list, g => g.RsvpName == "Ghost");
        var s = list.Single(g => g.RsvpName == "Seated");
        Assert.Equal("T", s.TableName);
        Assert.Equal("No pork", s.Dietary);
        Assert.All(list.Where(g => g.RsvpName == "Waiting"), g => Assert.Null(g.TableId));
    }

    // ── Add ──────────────────────────────────────────────────────────────────

    [Fact]
    public async Task AddGuestAsync_AddsCompanion_IncrementsGuestCount_AndSetsLabel()
    {
        using var db = CreateInMemoryDb();
        var rsvp = AddRsvp(db, "Joy", guests: 2, tableId: null);
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var guest = await service.AddGuestAsync(new GuestCreateRequest(rsvp.Id, "พี่ต่าย"));

        Assert.Equal("Joy (ผู้ติดตามคนที่ 2)", guest.Name);
        Assert.Equal("พี่ต่าย", guest.Label);
        Assert.Equal(3, guest.SortOrder);
        Assert.Null(guest.TableId);
        Assert.Equal(3, (await db.Rsvps.SingleAsync()).GuestCount);
    }

    [Fact]
    public async Task AddGuestAsync_ToFullySeatedRsvp_SetsStatusBackToPending()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 4);
        await db.SaveChangesAsync();
        var rsvp = AddRsvp(db, "Joy", guests: 1, tableId: table.Id);
        rsvp.Status = "confirmed";
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        await service.AddGuestAsync(new GuestCreateRequest(rsvp.Id, null));

        Assert.Equal("pending", (await db.Rsvps.SingleAsync()).Status);
    }

    [Fact]
    public async Task AddGuestAsync_RejectsWhenPartyHasTen()
    {
        using var db = CreateInMemoryDb();
        var rsvp = AddRsvp(db, "Big", guests: 10, tableId: null);
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.AddGuestAsync(new GuestCreateRequest(rsvp.Id, null)));
    }

    [Fact]
    public async Task AddGuestAsync_RejectsCancelledRsvp()
    {
        using var db = CreateInMemoryDb();
        var rsvp = AddRsvp(db, "Gone", guests: 0, tableId: null);
        rsvp.GuestCount = 1;
        rsvp.Status = "cancelled";
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.AddGuestAsync(new GuestCreateRequest(rsvp.Id, null)));
    }

    [Fact]
    public async Task AddGuestAsync_UnknownRsvp_ThrowsArgumentException()
    {
        using var db = CreateInMemoryDb();
        var service = new SeatingService(db);

        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.AddGuestAsync(new GuestCreateRequest(999, null)));
    }

    // ── Delete ───────────────────────────────────────────────────────────────

    [Fact]
    public async Task DeleteGuestAsync_RemovesGuest_DecrementsCount_AndConfirmsIfRestSeated()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 4);
        await db.SaveChangesAsync();
        var rsvp = AddRsvp(db, "Joy", guests: 2, tableId: table.Id);
        var companion = rsvp.Guests.Single(g => g.SortOrder == 2);
        companion.TableId = null;
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var deleted = await service.DeleteGuestAsync(companion.Id);

        Assert.True(deleted);
        var r = await db.Rsvps.Include(x => x.Guests).SingleAsync();
        Assert.Equal(1, r.GuestCount);
        Assert.Single(r.Guests);
        Assert.Equal("confirmed", r.Status);
    }

    [Fact]
    public async Task DeleteGuestAsync_RefusesLastGuestOfRsvp()
    {
        using var db = CreateInMemoryDb();
        var rsvp = AddRsvp(db, "Solo", guests: 1, tableId: null);
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.DeleteGuestAsync(rsvp.Guests.Single().Id));
    }

    [Fact]
    public async Task DeleteGuestAsync_Unknown_ReturnsFalse()
    {
        using var db = CreateInMemoryDb();
        var service = new SeatingService(db);

        Assert.False(await service.DeleteGuestAsync(999));
    }

    // ── Bulk assign ──────────────────────────────────────────────────────────

    [Fact]
    public async Task BulkAssignAsync_MovesAllGuests_AndSyncsStatus()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 3);
        await db.SaveChangesAsync();
        var rsvp = AddRsvp(db, "Joy", guests: 3, tableId: null);
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var moved = await service.BulkAssignAsync(
            new GuestBulkAssignRequest(rsvp.Guests.Select(g => g.Id).ToList(), table.Id));

        Assert.Equal(3, moved);
        Assert.All(await db.Guests.ToListAsync(), g => Assert.Equal(table.Id, g.TableId));
        Assert.Equal("confirmed", (await db.Rsvps.SingleAsync()).Status);
    }

    [Fact]
    public async Task BulkAssignAsync_OverCapacity_MovesNobody()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 2);
        await db.SaveChangesAsync();
        AddRsvp(db, "Seated", guests: 1, tableId: table.Id);
        var rsvp = AddRsvp(db, "Joy", guests: 2, tableId: null);
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        await Assert.ThrowsAsync<InvalidOperationException>(() => service.BulkAssignAsync(
            new GuestBulkAssignRequest(rsvp.Guests.Select(g => g.Id).ToList(), table.Id)));

        Assert.All(rsvp.Guests, g => Assert.Null(db.Guests.Single(x => x.Id == g.Id).TableId));
    }

    [Fact]
    public async Task BulkAssignAsync_GuestsAlreadyAtTable_DoNotCountTwice()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 2);
        await db.SaveChangesAsync();
        var rsvp = AddRsvp(db, "Joy", guests: 2, tableId: table.Id);
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var moved = await service.BulkAssignAsync(
            new GuestBulkAssignRequest(rsvp.Guests.Select(g => g.Id).ToList(), table.Id));

        Assert.Equal(2, moved);
    }

    [Fact]
    public async Task BulkAssignAsync_NullTable_UnassignsAll()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 2);
        await db.SaveChangesAsync();
        var rsvp = AddRsvp(db, "Joy", guests: 2, tableId: table.Id);
        rsvp.Status = "confirmed";
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        await service.BulkAssignAsync(new GuestBulkAssignRequest(rsvp.Guests.Select(g => g.Id).ToList(), null));

        Assert.All(await db.Guests.ToListAsync(), g => Assert.Null(g.TableId));
        Assert.Equal("pending", (await db.Rsvps.SingleAsync()).Status);
    }

    // ── Status sync ──────────────────────────────────────────────────────────

    [Fact]
    public async Task SyncRsvpStatusAsync_LeavesCancelledAlone()
    {
        using var db = CreateInMemoryDb();
        var rsvp = AddRsvp(db, "Gone", guests: 1, tableId: null);
        rsvp.Status = "cancelled";
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        await service.SyncRsvpStatusAsync(rsvp.Id);

        Assert.Equal("cancelled", (await db.Rsvps.SingleAsync()).Status);
    }

    // ── Export ───────────────────────────────────────────────────────────────

    [Fact]
    public async Task ExportGuestsCsvAsync_HasHeaderAndRow_ShowingLabel()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 2);
        await db.SaveChangesAsync();
        var rsvp = AddRsvp(db, "Joy, Jr", guests: 2, tableId: table.Id);
        rsvp.Guests.Single(g => g.SortOrder == 2).Label = "พี่อ้อม";
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var csv = await service.ExportGuestsCsvAsync();
        var lines = csv.TrimEnd().Split('\n').Select(l => l.TrimEnd('\r')).ToArray();

        Assert.Equal("Name,Label,Party,Table,Status,Dietary", lines[0]);
        Assert.Equal(3, lines.Length);
        Assert.Contains(lines, l => l.StartsWith("\"Joy, Jr (1)\",พี่อ้อม,\"Joy, Jr\",T,"));
    }
}
