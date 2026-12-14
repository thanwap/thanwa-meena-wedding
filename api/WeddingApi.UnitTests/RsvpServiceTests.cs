using Microsoft.EntityFrameworkCore;
using Moq;
using WeddingApi.Data;
using WeddingApi.Dtos;
using WeddingApi.Entities;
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

    // ── Real name of the RSVP's own guest ───────────────────────────────────

    private static Rsvp AddRsvpWithGuests(AppDbContext db, string name, string? ownerLabel, string? companionLabel = null)
    {
        var now = DateTime.UtcNow;
        var rsvp = new Rsvp
        {
            Name = name, Attending = true, GuestCount = 2, Status = "pending",
            CreatedAt = now, UpdatedAt = now,
        };
        rsvp.Guests.Add(new Guest { Name = name, Label = ownerLabel, SortOrder = 1, CreatedAt = now, UpdatedAt = now });
        rsvp.Guests.Add(new Guest { Name = $"{name} (ผู้ติดตามคนที่ 1)", Label = companionLabel, SortOrder = 2, CreatedAt = now, UpdatedAt = now });
        db.Rsvps.Add(rsvp);
        return rsvp;
    }

    [Fact]
    public async Task ListPagedAsync_CarriesOwnerRealName_IgnoringCompanionLabels()
    {
        using var db = CreateInMemoryDb();
        AddRsvpWithGuests(db, "จอย", ownerLabel: " จอยลดา ใจดี ");
        AddRsvpWithGuests(db, "Aom", ownerLabel: null, companionLabel: "Tom");
        AddRsvpWithGuests(db, "Ple", ownerLabel: "   ");
        await db.SaveChangesAsync();
        var service = new RsvpService(db, CreateMockSeating());

        var page = await service.ListPagedAsync(1, 20, null, null);

        Assert.Equal("จอยลดา ใจดี", page.Items.Single(r => r.Name == "จอย").RealName);
        Assert.Null(page.Items.Single(r => r.Name == "Aom").RealName);
        Assert.Null(page.Items.Single(r => r.Name == "Ple").RealName);
    }

    [Fact]
    public async Task ListPagedAsync_SearchMatchesOwnerRealName_NotCompanionLabel()
    {
        using var db = CreateInMemoryDb();
        AddRsvpWithGuests(db, "Joy", ownerLabel: "Joylada Jaidee");
        AddRsvpWithGuests(db, "Aom", ownerLabel: null, companionLabel: "Jaidee Friend");
        await db.SaveChangesAsync();
        var service = new RsvpService(db, CreateMockSeating());

        var page = await service.ListPagedAsync(1, 20, " JAIDEE ", null);

        var hit = Assert.Single(page.Items);
        Assert.Equal("Joy", hit.Name);
        Assert.Equal(1, page.TotalCount);
    }

    [Fact]
    public async Task GetAsync_CarriesOwnerRealName()
    {
        using var db = CreateInMemoryDb();
        var rsvp = AddRsvpWithGuests(db, "จอย", ownerLabel: "จอยลดา ใจดี");
        await db.SaveChangesAsync();
        var service = new RsvpService(db, CreateMockSeating());

        Assert.Equal("จอยลดา ใจดี", (await service.GetAsync(rsvp.Id))!.RealName);
    }

    // ── Side (groom / bride) ─────────────────────────────────────────────────

    [Theory]
    [InlineData("groom")]
    [InlineData("bride")]
    [InlineData(null)]
    public async Task UpdateSideAsync_SetsOrClearsSide(string? side)
    {
        using var db = CreateInMemoryDb();
        var rsvp = AddRsvpWithGuests(db, "Joy", ownerLabel: null);
        rsvp.Side = "bride";
        await db.SaveChangesAsync();
        var service = new RsvpService(db, CreateMockSeating());

        var result = await service.UpdateSideAsync(rsvp.Id, side);

        Assert.Equal(side, result!.Side);
        Assert.Equal(side, (await db.Rsvps.SingleAsync()).Side);
    }

    [Fact]
    public async Task UpdateSideAsync_RejectsUnknownSide()
    {
        using var db = CreateInMemoryDb();
        var rsvp = AddRsvpWithGuests(db, "Joy", ownerLabel: null);
        await db.SaveChangesAsync();
        var service = new RsvpService(db, CreateMockSeating());

        await Assert.ThrowsAsync<ArgumentException>(() => service.UpdateSideAsync(rsvp.Id, "Groom"));
    }

    [Fact]
    public async Task UpdateSideAsync_UnknownId_ReturnsNull()
    {
        using var db = CreateInMemoryDb();
        var service = new RsvpService(db, CreateMockSeating());

        Assert.Null(await service.UpdateSideAsync(999, "groom"));
    }

    [Fact]
    public async Task BatchUpdateSideAsync_SetsOnlyListedRsvps()
    {
        using var db = CreateInMemoryDb();
        var a = AddRsvpWithGuests(db, "A", ownerLabel: null);
        var b = AddRsvpWithGuests(db, "B", ownerLabel: null);
        var c = AddRsvpWithGuests(db, "C", ownerLabel: null);
        await db.SaveChangesAsync();
        var service = new RsvpService(db, CreateMockSeating());

        var count = await service.BatchUpdateSideAsync([a.Id, b.Id], "groom");

        Assert.Equal(2, count);
        Assert.Equal("groom", (await db.Rsvps.FindAsync(a.Id))!.Side);
        Assert.Equal("groom", (await db.Rsvps.FindAsync(b.Id))!.Side);
        Assert.Null((await db.Rsvps.FindAsync(c.Id))!.Side);
    }

    [Theory]
    [InlineData("groom", "A")]
    [InlineData("bride", "B")]
    [InlineData("none", "C")]
    public async Task ListPagedAsync_FiltersBySide(string side, string expected)
    {
        using var db = CreateInMemoryDb();
        AddRsvpWithGuests(db, "A", ownerLabel: null).Side = "groom";
        AddRsvpWithGuests(db, "B", ownerLabel: null).Side = "bride";
        AddRsvpWithGuests(db, "C", ownerLabel: null);
        await db.SaveChangesAsync();
        var service = new RsvpService(db, CreateMockSeating());

        var page = await service.ListPagedAsync(1, 20, null, null, side);

        Assert.Equal(expected, Assert.Single(page.Items).Name);
    }

    [Fact]
    public async Task ListPagedAsync_AnyOtherSideValue_DoesNotFilter()
    {
        using var db = CreateInMemoryDb();
        AddRsvpWithGuests(db, "A", ownerLabel: null).Side = "groom";
        AddRsvpWithGuests(db, "C", ownerLabel: null);
        await db.SaveChangesAsync();
        var service = new RsvpService(db, CreateMockSeating());

        Assert.Equal(2, (await service.ListPagedAsync(1, 20, null, null, "all")).TotalCount);
    }

    [Fact]
    public async Task AdminCreateAsync_StoresSide()
    {
        using var db = CreateInMemoryDb();
        var service = new RsvpService(db, CreateMockSeating());

        var dto = await service.AdminCreateAsync(
            new AdminRsvpCreateRequest(true, "Aunt", 1, null, null, "confirmed", "bride"));

        Assert.Equal("bride", dto.Side);
    }

    [Fact]
    public async Task ExportCsvAsync_IncludesSideColumn()
    {
        using var db = CreateInMemoryDb();
        AddRsvpWithGuests(db, "A", ownerLabel: null).Side = "groom";
        await db.SaveChangesAsync();
        var service = new RsvpService(db, CreateMockSeating());

        var lines = (await service.ExportCsvAsync()).Split('\n');

        Assert.Contains(",Status,Side,", lines[0]);
        Assert.Contains(",groom,", lines[1]);
    }
}
