using Microsoft.EntityFrameworkCore;
using WeddingApi.Data;
using WeddingApi.Dtos;
using WeddingApi.Entities;
using WeddingApi.Services;

namespace WeddingApi.UnitTests;

public class SettingsServiceTests
{
    private static AppDbContext CreateInMemoryDb() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);

    [Fact]
    public async Task GetSideColorsAsync_ReturnsDefaults_WhenNothingSaved()
    {
        using var db = CreateInMemoryDb();
        var service = new SettingsService(db);

        var colors = await service.GetSideColorsAsync();

        Assert.Equal(SettingsService.DefaultGroomColor, colors.Groom);
        Assert.Equal(SettingsService.DefaultBrideColor, colors.Bride);
    }

    [Fact]
    public async Task UpdateSideColorsAsync_SavesLowercase_AndOverwrites()
    {
        using var db = CreateInMemoryDb();
        var service = new SettingsService(db);

        await service.UpdateSideColorsAsync(new SideColorsDto("#AABBCC", "#112233"));
        var colors = await service.UpdateSideColorsAsync(new SideColorsDto("#AABBCC", "#FFEEDD"));

        Assert.Equal(new SideColorsDto("#aabbcc", "#ffeedd"), colors);
        Assert.Equal(2, await db.AppSettings.CountAsync());
    }

    [Theory]
    [InlineData("red", "#ffffff")]
    [InlineData("#fff", "#ffffff")]
    [InlineData("#ffffff", "#gggggg")]
    [InlineData("#ffffff", "")]
    public async Task UpdateSideColorsAsync_RejectsNonHex(string groom, string bride)
    {
        using var db = CreateInMemoryDb();
        var service = new SettingsService(db);

        await Assert.ThrowsAsync<ArgumentException>(
            () => service.UpdateSideColorsAsync(new SideColorsDto(groom, bride)));
    }

    [Fact]
    public async Task GetSideColorsAsync_FallsBackToDefault_ForACorruptStoredValue()
    {
        using var db = CreateInMemoryDb();
        db.AppSettings.Add(new AppSetting { Key = SettingsService.GroomColorKey, Value = "oops", UpdatedAt = DateTime.UtcNow });
        await db.SaveChangesAsync();
        var service = new SettingsService(db);

        Assert.Equal(SettingsService.DefaultGroomColor, (await service.GetSideColorsAsync()).Groom);
    }
}
