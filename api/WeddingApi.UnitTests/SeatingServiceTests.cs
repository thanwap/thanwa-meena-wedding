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
}
