using Microsoft.EntityFrameworkCore;
using Moq;
using WeddingApi.Data;
using WeddingApi.Dtos;
using WeddingApi.Services;

namespace WeddingApi.UnitTests;

public class RsvpServiceTests
{
    private static AppDbContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private static ISeatingService CreateMockSeating()
    {
        var mock = new Mock<ISeatingService>();
        mock.Setup(s => s.GenerateGuestsForRsvpAsync(It.IsAny<int>()))
            .ReturnsAsync(new List<GuestDto>());
        mock.Setup(s => s.DeleteGuestsByRsvpAsync(It.IsAny<int>()))
            .Returns(Task.CompletedTask);
        return mock.Object;
    }

    [Fact]
    public async Task CreateAsync_WithValidData_ReturnsDto_WithStatusPending()
    {
        using var db = CreateInMemoryDb();
        var service = new RsvpService(db, CreateMockSeating());

        var request = new RsvpCreateRequest(
            Attending: true,
            Name: "Thanwa P",
            GuestCount: 2,
            Dietary: null,
            Message: "Looking forward to it!",
            HpWebsite: null);

        var result = await service.CreateAsync(request);

        Assert.NotNull(result);
        Assert.True(result.Id > 0);
        Assert.Equal("Thanwa P", result.Name);
        Assert.Equal(2, result.GuestCount);
        Assert.Equal("pending", result.Status);
        Assert.True(result.Attending);
    }

    [Fact]
    public async Task CreateAsync_WithHoneypotFilled_ThrowsInvalidOperationException()
    {
        using var db = CreateInMemoryDb();
        var service = new RsvpService(db, CreateMockSeating());

        var request = new RsvpCreateRequest(
            Attending: true,
            Name: "Bot",
            GuestCount: 1,
            Dietary: null,
            Message: null,
            HpWebsite: "http://spam.example.com");

        await Assert.ThrowsAsync<InvalidOperationException>(
            () => service.CreateAsync(request));
    }

    [Fact]
    public async Task DeleteAsync_SoftDeletes_SetsDeletedAt()
    {
        using var db = CreateInMemoryDb();
        var service = new RsvpService(db, CreateMockSeating());

        // Create an RSVP directly in the DB
        var rsvp = new WeddingApi.Entities.Rsvp
        {
            Name = "Meena T",
            GuestCount = 1,
            Attending = true,
            Status = "pending",
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };
        db.Rsvps.Add(rsvp);
        await db.SaveChangesAsync();

        var result = await service.DeleteAsync(rsvp.Id);

        Assert.True(result);

        // Use IgnoreQueryFilters to bypass the soft-delete filter and verify DeletedAt was set
        var deleted = await db.Rsvps.IgnoreQueryFilters().FirstOrDefaultAsync(r => r.Id == rsvp.Id);
        Assert.NotNull(deleted);
        Assert.NotNull(deleted.DeletedAt);
    }

    private static WeddingApi.Entities.Rsvp AddRsvp(AppDbContext db, string name)
    {
        var rsvp = new WeddingApi.Entities.Rsvp
        {
            Name = name,
            GuestCount = 1,
            Attending = true,
            Status = "pending",
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };
        db.Rsvps.Add(rsvp);
        return rsvp;
    }

    [Fact]
    public async Task DeleteAsync_RemovesTheRsvpsGuests()
    {
        using var db = CreateInMemoryDb();
        var seating = new Mock<ISeatingService>();
        var service = new RsvpService(db, seating.Object);
        var rsvp = AddRsvp(db, "Meena T");
        await db.SaveChangesAsync();

        await service.DeleteAsync(rsvp.Id);

        seating.Verify(s => s.DeleteGuestsByRsvpAsync(rsvp.Id), Times.Once);
    }

    [Fact]
    public async Task BatchDeleteAsync_RemovesEachRsvpsGuests()
    {
        using var db = CreateInMemoryDb();
        var seating = new Mock<ISeatingService>();
        var service = new RsvpService(db, seating.Object);
        var a = AddRsvp(db, "A");
        var b = AddRsvp(db, "B");
        await db.SaveChangesAsync();

        await service.BatchDeleteAsync([a.Id, b.Id]);

        seating.Verify(s => s.DeleteGuestsByRsvpAsync(a.Id), Times.Once);
        seating.Verify(s => s.DeleteGuestsByRsvpAsync(b.Id), Times.Once);
    }

    [Fact]
    public async Task UpdateGuestCountAsync_ResyncsRsvpStatus()
    {
        using var db = CreateInMemoryDb();
        var seating = new Mock<ISeatingService>();
        var service = new RsvpService(db, seating.Object);
        var rsvp = AddRsvp(db, "Meena T");
        await db.SaveChangesAsync();

        await service.UpdateGuestCountAsync(rsvp.Id, 3);

        seating.Verify(s => s.SyncRsvpStatusAsync(rsvp.Id), Times.Once);
    }

    [Fact]
    public void GetStats_ComputesCorrectTotals_FromMixedList()
    {
        using var db = CreateInMemoryDb();
        var service = new RsvpService(db, CreateMockSeating());

        var rsvps = new List<RsvpDto>
        {
            new(1, true,  "Alice", 2, null, null, "confirmed", DateTime.UtcNow, DateTime.UtcNow),
            new(2, true,  "Bob",   3, null, null, "pending",   DateTime.UtcNow, DateTime.UtcNow),
            new(3, false, "Carol", 1, null, null, "cancelled", DateTime.UtcNow, DateTime.UtcNow),
            new(4, true,  "Dave",  1, null, null, "pending",   DateTime.UtcNow, DateTime.UtcNow),
        };

        var stats = service.GetStats(rsvps);

        Assert.Equal(4, stats.Total);
        Assert.Equal(3, stats.Attending);
        Assert.Equal(1, stats.Declining);
        Assert.Equal(6, stats.TotalGuests);  // Alice(2) + Bob(3) + Dave(1) = 6 (Carol not attending)
        Assert.Equal(2, stats.Pending);
        Assert.Equal(1, stats.Confirmed);
        Assert.Equal(1, stats.Cancelled);
    }

    [Fact]
    public async Task UpdateGuestCountAsync_CancelledRsvp_ChangesCountWithoutCreatingGuests()
    {
        using var db = CreateInMemoryDb();
        var service = new RsvpService(db, CreateMockSeating());
        var rsvp = AddRsvp(db, "Meena T");
        rsvp.Status = "cancelled";
        await db.SaveChangesAsync();

        var updated = await service.UpdateGuestCountAsync(rsvp.Id, 3);

        Assert.Equal(3, updated!.GuestCount);
        Assert.Equal("cancelled", updated.Status);
        Assert.Empty(db.Guests.Where(g => g.RsvpId == rsvp.Id));
    }

    [Fact]
    public async Task GetStatsAsync_TotalGuests_LeavesOutCancelledParties()
    {
        using var db = CreateInMemoryDb();
        var service = new RsvpService(db, CreateMockSeating());
        var kept = AddRsvp(db, "Kept");
        kept.GuestCount = 2;
        var gone = AddRsvp(db, "Gone");
        gone.GuestCount = 5;
        gone.Status = "cancelled";
        await db.SaveChangesAsync();

        var stats = await service.GetStatsAsync();

        Assert.Equal(2, stats.TotalGuests);
        Assert.Equal(1, stats.Cancelled);
    }
}
