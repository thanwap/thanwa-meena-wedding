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

    private static WeddingTable AddTable(AppDbContext db, int capacity, string name = "T")
    {
        var now = DateTime.UtcNow;
        var table = new WeddingTable { Name = name, Capacity = capacity, CreatedAt = now, UpdatedAt = now };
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

    [Fact]
    public async Task SearchGuestsAsync_MatchesNameAndLabel_IgnoringCase()
    {
        using var db = CreateInMemoryDb();
        var rsvp = AddRsvp(db, "Joy", guests: 2, tableId: null);
        rsvp.Guests.Single(g => g.SortOrder == 2).Label = "Aom Smith";
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        Assert.Equal("Aom Smith", Assert.Single(await service.SearchGuestsAsync(" aOM ")).GuestName);
        // "joy" matches both generated names ("Joy", "Joy (1)"), whatever the case
        Assert.Equal(["Joy", "Aom Smith"], (await service.SearchGuestsAsync("joy")).Select(r => r.GuestName));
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

    // ── Order inside a table ─────────────────────────────────────────────────

    [Fact]
    public async Task GetOverviewAsync_ListsTableGuestsByParty_OwnerThenCompanions()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 8);
        await db.SaveChangesAsync();
        AddRsvp(db, "A", guests: 3, tableId: table.Id);
        AddRsvp(db, "B", guests: 2, tableId: table.Id);
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var overview = await service.GetOverviewAsync();

        Assert.Equal(new[] { "A", "A (1)", "A (2)", "B", "B (1)" },
            overview.Tables.Single().Guests.Select(g => g.Name));
    }

    [Fact]
    public async Task GetOverviewAsync_GuestsCarryTheirRsvpSide()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 8);
        await db.SaveChangesAsync();
        AddRsvp(db, "A", guests: 2, tableId: table.Id).Side = "groom";
        AddRsvp(db, "B", guests: 1, tableId: null).Side = "bride";
        AddRsvp(db, "C", guests: 1, tableId: table.Id);
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var overview = await service.GetOverviewAsync();

        Assert.Equal(new string?[] { "groom", "groom", null },
            overview.Tables.Single().Guests.Select(g => g.RsvpSide));
        Assert.Equal("bride", overview.UnassignedGuests.Single().RsvpSide);
    }

    [Fact]
    public async Task SearchGuestsAsync_ListsTableMatesByParty()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 8);
        await db.SaveChangesAsync();
        AddRsvp(db, "A", guests: 2, tableId: table.Id);
        AddRsvp(db, "B", guests: 2, tableId: table.Id);
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var result = Assert.Single(await service.SearchGuestsAsync("B (1)"));

        Assert.Equal(new[] { "A", "A (1)", "B", "B (1)" }, result.Table!.Guests);
    }

    [Fact]
    public async Task SearchGuestsAsync_SkipsGuestsOfDeletedRsvps()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 8);
        await db.SaveChangesAsync();
        AddRsvp(db, "Joy", guests: 1, tableId: table.Id);
        AddRsvp(db, "Joy Ghost", guests: 1, tableId: table.Id, deleted: true);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        var service = new SeatingService(db);

        var hit = Assert.Single(await service.SearchGuestsAsync("joy"));

        Assert.Equal("Joy", hit.GuestName);
        Assert.Equal(["Joy"], hit.Table!.Guests);
    }

    [Fact]
    public async Task SearchGuestsAsync_KeepsEachPartyTogether()
    {
        using var db = CreateInMemoryDb();
        AddRsvp(db, "Joy A", guests: 2, tableId: null);
        AddRsvp(db, "Joy B", guests: 2, tableId: null);
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var names = (await service.SearchGuestsAsync("joy")).Select(r => r.GuestName);

        Assert.Equal(["Joy A", "Joy A (1)", "Joy B", "Joy B (1)"], names);
    }

    [Theory]
    [InlineData("5", "5.  เพื่อนพ่อ 2")]           // not 15, nor "… 5"
    [InlineData("โต๊ะ 5", "5.  เพื่อนพ่อ 2")]
    [InlineData("5. เพื่อนพ่อ2", "5.  เพื่อนพ่อ 2")] // spaces don't matter
    [InlineData("kmitl", "29. KMITL 1")]
    [InlineData("ไทยเบฟ", "10. ไทยเบฟ 5", "15. ไทยเบฟ 3")]
    [InlineData("99")]
    [InlineData("โต๊ะ")]
    public async Task SearchGuestsAsync_FindsTablesByNumberOrName(string query, params string[] expected)
    {
        using var db = CreateInMemoryDb();
        foreach (var name in new[] { "15. ไทยเบฟ 3", "29. KMITL 1", "10. ไทยเบฟ 5", "5.  เพื่อนพ่อ 2" })
            AddTable(db, capacity: 8, name);
        await db.SaveChangesAsync();
        // The "(5)" companion must not come up when looking for table 5
        AddRsvp(db, "Joy", guests: 6, tableId: db.WeddingTables.Single(t => t.Name == "5.  เพื่อนพ่อ 2").Id);
        await db.SaveChangesAsync();

        var results = await new SeatingService(db).SearchGuestsAsync(query);

        Assert.All(results, r => Assert.Null(r.GuestName));
        Assert.Equal(expected, results.Select(r => r.Table!.TableName));
        Assert.All(results, r => Assert.Equal(r.Table!.TableName.StartsWith("5.") ? 6 : 0, r.Table.Guests.Count));
    }

    [Fact]
    public async Task SearchGuestsAsync_ListsGuestsBeforeTables()
    {
        using var db = CreateInMemoryDb();
        AddTable(db, capacity: 8, "23. บ้านพี่เอก");
        AddRsvp(db, "เอก", guests: 1, tableId: null);
        await db.SaveChangesAsync();

        var results = await new SeatingService(db).SearchGuestsAsync("เอก");

        Assert.Equal(["เอก", null], results.Select(r => r.GuestName));
    }

    // ── Paged list ───────────────────────────────────────────────────────────

    [Fact]
    public async Task ListGuestsPagedAsync_ReturnsOnePage_InPartyOrder()
    {
        using var db = CreateInMemoryDb();
        for (var i = 1; i <= 5; i++) AddRsvp(db, $"P{i}", guests: 5, tableId: null);
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var page = await service.ListGuestsPagedAsync(new GuestListQuery(Page: 2, PageSize: 10));

        Assert.Equal(25, page.TotalCount);
        Assert.Equal(3, page.TotalPages);
        Assert.Equal(10, page.Items.Count);
        Assert.Equal(new[] { "P3", "P3", "P3", "P3", "P3", "P4", "P4", "P4", "P4", "P4" },
            page.Items.Select(g => g.RsvpName));
        Assert.Equal(Enumerable.Range(1, 5).Concat(Enumerable.Range(1, 5)),
            page.Items.Select(g => g.SortOrder));
    }

    [Fact]
    public async Task ListGuestsPagedAsync_SearchMatchesName_Label_AndParty_IgnoringCase()
    {
        using var db = CreateInMemoryDb();
        var joy = AddRsvp(db, "Joy", guests: 2, tableId: null);
        AddRsvp(db, "Ann", guests: 1, tableId: null);
        await db.SaveChangesAsync();
        joy.Guests.Single(g => g.SortOrder == 2).Label = "Aom";
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var byLabel = await service.ListGuestsPagedAsync(new GuestListQuery(Search: " aOM "));
        var byParty = await service.ListGuestsPagedAsync(new GuestListQuery(Search: "joy"));
        var byName = await service.ListGuestsPagedAsync(new GuestListQuery(Search: "ANN"));

        Assert.Equal("Aom", Assert.Single(byLabel.Items).Label);
        Assert.Equal(2, byParty.TotalCount);
        Assert.Equal("Ann", Assert.Single(byName.Items).Name);
    }

    [Fact]
    public async Task ListGuestsPagedAsync_FiltersByTable_OrUnassigned()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 8);
        await db.SaveChangesAsync();
        AddRsvp(db, "Seated", guests: 3, tableId: table.Id);
        AddRsvp(db, "Waiting", guests: 2, tableId: null);
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var atTable = await service.ListGuestsPagedAsync(new GuestListQuery(Table: table.Id.ToString()));
        var unassigned = await service.ListGuestsPagedAsync(new GuestListQuery(Table: "unassigned"));
        var all = await service.ListGuestsPagedAsync(new GuestListQuery(Table: "all"));

        Assert.Equal(3, atTable.TotalCount);
        Assert.All(atTable.Items, g => Assert.Equal(table.Id, g.TableId));
        Assert.Equal(2, unassigned.TotalCount);
        Assert.Equal(5, all.TotalCount);
    }

    [Fact]
    public async Task ListGuestsPagedAsync_StatsAndTableSeats_CoverEveryLiveGuest_NotTheFilter()
    {
        using var db = CreateInMemoryDb();
        var table = AddTable(db, capacity: 8);
        await db.SaveChangesAsync();
        AddRsvp(db, "Seated", guests: 3, tableId: table.Id);
        AddRsvp(db, "Waiting", guests: 2, tableId: null);
        AddRsvp(db, "Ghost", guests: 2, tableId: table.Id, deleted: true);
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var page = await service.ListGuestsPagedAsync(new GuestListQuery(Search: "waiting"));

        Assert.Equal(new GuestStatsDto(5, 3, 2), page.Stats);
        var seats = Assert.Single(page.Tables);
        Assert.Equal(new TableSeatsDto(table.Id, "T", 8, 3), seats);
        Assert.DoesNotContain(page.Items, g => g.RsvpName == "Ghost");
    }

    [Fact]
    public async Task ListGuestsPagedAsync_ItemsCarryPartySize()
    {
        using var db = CreateInMemoryDb();
        AddRsvp(db, "Trio", guests: 3, tableId: null);
        AddRsvp(db, "Solo", guests: 1, tableId: null);
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var page = await service.ListGuestsPagedAsync(new GuestListQuery());

        Assert.All(page.Items.Where(g => g.RsvpName == "Trio"), g => Assert.Equal(3, g.PartySize));
        Assert.Equal(1, page.Items.Single(g => g.RsvpName == "Solo").PartySize);
    }

    [Fact]
    public async Task ListPartiesAsync_ListsAttendingLiveParties_WithSize()
    {
        using var db = CreateInMemoryDb();
        AddRsvp(db, "Bee", guests: 2, tableId: null);
        AddRsvp(db, "Ant", guests: 1, tableId: null);
        AddRsvp(db, "Ghost", guests: 1, tableId: null, deleted: true);
        AddRsvp(db, "Gone", guests: 1, tableId: null).Status = "cancelled";
        var declined = AddRsvp(db, "No", guests: 0, tableId: null);
        declined.Attending = false;
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        var parties = await service.ListPartiesAsync();

        Assert.Equal(new[] { "Ant", "Bee" }, parties.Select(p => p.RsvpName));
        Assert.Equal(2, parties.Single(p => p.RsvpName == "Bee").Size);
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

        Assert.Equal("Name,Label,Party,Table,Zone,Status,Dietary", lines[0]);
        Assert.Equal(3, lines.Length);
        Assert.Contains(lines, l => l.StartsWith("\"Joy, Jr (1)\",พี่อ้อม,\"Joy, Jr\",T,"));
    }

    [Fact]
    public async Task RegenerateGuestsForRsvpAsync_CancelledRsvp_Throws()
    {
        using var db = CreateInMemoryDb();
        var rsvp = AddRsvp(db, "Cancelled", 0, null);
        rsvp.Status = "cancelled";
        await db.SaveChangesAsync();
        var service = new SeatingService(db);

        await Assert.ThrowsAsync<InvalidOperationException>(() => service.RegenerateGuestsForRsvpAsync(rsvp.Id));
        Assert.Empty(db.Guests.Where(g => g.RsvpId == rsvp.Id));
    }

    [Fact]
    public async Task FloorElements_CreateUpdateMoveDelete_AndShowInOverview()
    {
        using var db = CreateInMemoryDb();
        var service = new SeatingService(db);

        var created = await service.CreateElementAsync(
            new FloorElementCreateRequest("  เวทีนักร้อง ", "rectangle", 400, 160, PositionX: -20, PositionY: 300));
        Assert.Equal("เวทีนักร้อง", created.Label);
        Assert.Equal(0, created.PositionX); // clamped onto the canvas
        Assert.Equal(300, created.PositionY);

        var updated = await service.UpdateElementAsync(created.Id,
            new FloorElementUpdateRequest("ลำโพง", "circle", 120, null));
        Assert.NotNull(updated);
        Assert.Equal(("ลำโพง", "circle", 120d, 160d), (updated.Label, updated.Shape, updated.Width, updated.Height));

        Assert.True(await service.UpdateElementPositionAsync(created.Id, new WeddingTablePositionRequest(50, 60)));
        var overview = await service.GetOverviewAsync();
        var element = Assert.Single(overview.Elements!);
        Assert.Equal((50d, 60d), (element.PositionX, element.PositionY));
        Assert.Empty(overview.Tables);

        Assert.True(await service.DeleteElementAsync(created.Id));
        Assert.False(await service.DeleteElementAsync(created.Id));
        Assert.Null(await service.UpdateElementAsync(created.Id, new FloorElementUpdateRequest("x", null, null, null)));
        Assert.Empty((await service.GetOverviewAsync()).Elements!);
    }

    [Theory]
    [InlineData(0, 0)]
    [InlineData(45.4, 45)]
    [InlineData(-90, 270)]
    [InlineData(450, 90)]
    [InlineData(360, 0)]
    public void NormalizeRotation_WrapsToWholeDegrees(double input, double expected) =>
        Assert.Equal(expected, SeatingService.NormalizeRotation(input));

    [Fact]
    public async Task FloorElements_OnlyRectanglesRotate()
    {
        using var db = CreateInMemoryDb();
        var service = new SeatingService(db);

        var stage = await service.CreateElementAsync(new FloorElementCreateRequest("Stage", "rectangle", 400, 160, Rotation: -90));
        Assert.Equal(270, stage.Rotation);
        var speaker = await service.CreateElementAsync(new FloorElementCreateRequest("Speaker", "circle", 120, 120, Rotation: 45));
        Assert.Equal(0, speaker.Rotation);

        var turned = await service.UpdateElementAsync(stage.Id, new FloorElementUpdateRequest(null, null, null, null, 30));
        Assert.Equal(30, turned!.Rotation);
        // Becoming a circle drops the rotation
        var round = await service.UpdateElementAsync(stage.Id, new FloorElementUpdateRequest(null, "circle", null, null));
        Assert.Equal(0, round!.Rotation);
    }
}
