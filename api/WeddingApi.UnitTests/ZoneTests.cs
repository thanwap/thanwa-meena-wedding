using Microsoft.EntityFrameworkCore;
using WeddingApi.Data;
using WeddingApi.Dtos;
using WeddingApi.Entities;
using WeddingApi.Services;

namespace WeddingApi.UnitTests;

public class ZoneTests
{
    private static AppDbContext CreateDb() =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

    private static async Task<WeddingTable> AddTableAsync(AppDbContext db, string name, string? guest = null)
    {
        var table = new WeddingTable { Name = name, Capacity = 8 };
        db.WeddingTables.Add(table);
        if (guest is not null)
        {
            var rsvp = new Rsvp { Name = guest, Attending = true, GuestCount = 1 };
            rsvp.Guests.Add(new Guest { Name = guest, SortOrder = 1, Table = table });
            db.Rsvps.Add(rsvp);
        }
        await db.SaveChangesAsync();
        return table;
    }

    [Fact]
    public async Task Create_TrimsAndStoresBlankDirectionsAsNull()
    {
        using var db = CreateDb();
        var zone = await new ZoneService(db).CreateAsync(new ZoneRequest(" A ", "  "));
        Assert.Equal(("A", (string?)null, 0), (zone.Name, zone.Directions, zone.TableCount));
    }

    [Fact]
    public async Task Names_AreRequiredAndUniqueIgnoringCase()
    {
        using var db = CreateDb();
        var service = new ZoneService(db);
        var a = await service.CreateAsync(new ZoneRequest("Garden", null));
        await service.CreateAsync(new ZoneRequest("B", null));

        await Assert.ThrowsAsync<InvalidOperationException>(() => service.CreateAsync(new ZoneRequest(" ", null)));
        await Assert.ThrowsAsync<InvalidOperationException>(() => service.CreateAsync(new ZoneRequest("garden", null)));
        await Assert.ThrowsAsync<InvalidOperationException>(() => service.UpdateAsync(a.Id, new ZoneRequest("b", null)));

        // Keeping its own name is not a duplicate
        var updated = await service.UpdateAsync(a.Id, new ZoneRequest("garden", "ริมสระ"));
        Assert.Equal(("garden", "ริมสระ"), (updated!.Name, updated.Directions));
    }

    [Fact]
    public async Task Delete_KeepsTablesAndGuests_WithoutAZone()
    {
        using var db = CreateDb();
        var table = await AddTableAsync(db, "1", "จอย");
        var zones = new ZoneService(db);
        var zone = await zones.CreateAsync(new ZoneRequest("A", null));
        var seating = new SeatingService(db);
        await seating.BulkSetZoneAsync(new TableBulkZoneRequest([table.Id], zone.Id));
        Assert.Equal(1, (await zones.ListAsync()).Single().TableCount);

        Assert.True(await zones.DeleteAsync(zone.Id));
        Assert.False(await zones.DeleteAsync(zone.Id));

        var after = (await seating.GetOverviewAsync()).Tables.Single();
        Assert.Null(after.ZoneId);
        Assert.Single(after.Guests);
    }

    [Fact]
    public async Task BulkSetZone_SetsAndClears_AndRefusesUnknownIds()
    {
        using var db = CreateDb();
        var one = await AddTableAsync(db, "1");
        var two = await AddTableAsync(db, "2");
        var zone = await new ZoneService(db).CreateAsync(new ZoneRequest("A", null));
        var seating = new SeatingService(db);

        await seating.BulkSetZoneAsync(new TableBulkZoneRequest([one.Id, two.Id], zone.Id));
        Assert.All((await seating.GetOverviewAsync()).Tables, t => Assert.Equal("A", t.ZoneName));

        await Assert.ThrowsAsync<ArgumentException>(() =>
            seating.BulkSetZoneAsync(new TableBulkZoneRequest([one.Id], 999)));
        await Assert.ThrowsAsync<ArgumentException>(() =>
            seating.BulkSetZoneAsync(new TableBulkZoneRequest([one.Id, 999], null)));
        Assert.Equal(zone.Id, one.ZoneId);

        await seating.BulkSetZoneAsync(new TableBulkZoneRequest([one.Id], null));
        Assert.Null(one.ZoneId);
        Assert.Equal(zone.Id, two.ZoneId);
    }

    [Fact]
    public async Task UpdateTable_ZoneId_NullKeeps_ZeroClears()
    {
        using var db = CreateDb();
        var table = await AddTableAsync(db, "1");
        var zone = await new ZoneService(db).CreateAsync(new ZoneRequest("A", null));
        var seating = new SeatingService(db);

        Assert.Equal("A", (await seating.UpdateTableAsync(table.Id, new(null, null, null, zone.Id)))!.ZoneName);
        Assert.Equal("A", (await seating.UpdateTableAsync(table.Id, new("1b", null, null)))!.ZoneName);
        Assert.Null((await seating.UpdateTableAsync(table.Id, new(null, null, null, 0)))!.ZoneId);
        await Assert.ThrowsAsync<ArgumentException>(() =>
            seating.UpdateTableAsync(table.Id, new(null, null, null, 999)));
    }

    [Fact]
    public async Task Search_ReturnsZoneAndDirections_OrNullsWithoutAZone()
    {
        using var db = CreateDb();
        var table = await AddTableAsync(db, "1", "จอย");
        await AddTableAsync(db, "2", "ต้อม");
        var zone = await new ZoneService(db).CreateAsync(new ZoneRequest("A", "ซ้ายเวที"));
        var seating = new SeatingService(db);
        await seating.BulkSetZoneAsync(new TableBulkZoneRequest([table.Id], zone.Id));

        var found = (await seating.SearchGuestsAsync("จอย")).Single().Table!;
        Assert.Equal(("1", "A", "ซ้ายเวที"), (found.TableName, found.ZoneName, found.ZoneDirections));
        var other = (await seating.SearchGuestsAsync("ต้อม")).Single().Table!;
        Assert.Null(other.ZoneName);

        Assert.Contains("จอย,,จอย,1,A,", await seating.ExportGuestsCsvAsync());
        var page = await seating.ListGuestsPagedAsync(new GuestListQuery(Search: "จอย"));
        Assert.Equal("A", page.Items.Single().ZoneName);
        Assert.Equal("A", page.Tables.Single(t => t.Id == table.Id).ZoneName);
    }
}
