using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using WeddingApi.Data;
using WeddingApi.Dtos;
using WeddingApi.Entities;

namespace WeddingApi.Services;

public partial class SettingsService : ISettingsService
{
    public const string GroomColorKey = "side.groom.color";
    public const string BrideColorKey = "side.bride.color";
    public const string DefaultGroomColor = "#dbeafe";
    public const string DefaultBrideColor = "#fce7f3";

    [GeneratedRegex("^#[0-9a-fA-F]{6}$")]
    private static partial Regex HexColor();

    public static bool IsHexColor(string? value) => value is not null && HexColor().IsMatch(value);

    private readonly AppDbContext _db;

    public SettingsService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<SideColorsDto> GetSideColorsAsync()
    {
        var values = await _db.AppSettings
            .Where(s => s.Key == GroomColorKey || s.Key == BrideColorKey)
            .ToDictionaryAsync(s => s.Key, s => s.Value);

        return new SideColorsDto(
            ValidOr(values.GetValueOrDefault(GroomColorKey), DefaultGroomColor),
            ValidOr(values.GetValueOrDefault(BrideColorKey), DefaultBrideColor));
    }

    public async Task<SideColorsDto> UpdateSideColorsAsync(SideColorsDto colors)
    {
        if (!IsHexColor(colors.Groom) || !IsHexColor(colors.Bride))
            throw new ArgumentException("Colours must be in #rrggbb form.", nameof(colors));

        var now = DateTime.UtcNow;
        await UpsertAsync(GroomColorKey, colors.Groom.ToLowerInvariant(), now);
        await UpsertAsync(BrideColorKey, colors.Bride.ToLowerInvariant(), now);
        await _db.SaveChangesAsync();
        return await GetSideColorsAsync();
    }

    private async Task UpsertAsync(string key, string value, DateTime now)
    {
        var setting = await _db.AppSettings.FirstOrDefaultAsync(s => s.Key == key);
        if (setting is null)
        {
            _db.AppSettings.Add(new AppSetting { Key = key, Value = value, UpdatedAt = now });
        }
        else
        {
            setting.Value = value;
            setting.UpdatedAt = now;
        }
    }

    private static string ValidOr(string? value, string fallback) => IsHexColor(value) ? value! : fallback;
}
