using WeddingApi.Dtos;

namespace WeddingApi.Services;

public interface IZoneService
{
    Task<List<ZoneDto>> ListAsync();
    Task<ZoneDto> CreateAsync(ZoneRequest request);
    Task<ZoneDto?> UpdateAsync(int id, ZoneRequest request);
    Task<bool> DeleteAsync(int id);
}
