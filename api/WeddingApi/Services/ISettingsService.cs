using WeddingApi.Dtos;

namespace WeddingApi.Services;

public interface ISettingsService
{
    Task<SideColorsDto> GetSideColorsAsync();
    Task<SideColorsDto> UpdateSideColorsAsync(SideColorsDto colors);
}
