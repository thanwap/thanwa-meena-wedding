using WeddingApi.Dtos;

namespace WeddingApi.Services;

public interface ISeatingService
{
    Task<SeatingOverviewDto> GetOverviewAsync();
    Task<WeddingTableDto> CreateTableAsync(WeddingTableCreateRequest request);
    Task<WeddingTableDto?> UpdateTableAsync(int id, WeddingTableUpdateRequest request);
    Task<bool> UpdateTablePositionAsync(int id, WeddingTablePositionRequest request);
    Task<bool> DeleteTableAsync(int id);
    Task<int> BulkSetZoneAsync(TableBulkZoneRequest request);
    Task<FloorElementDto> CreateElementAsync(FloorElementCreateRequest request);
    Task<FloorElementDto?> UpdateElementAsync(int id, FloorElementUpdateRequest request);
    Task<bool> UpdateElementPositionAsync(int id, WeddingTablePositionRequest request);
    Task<bool> DeleteElementAsync(int id);
    Task<List<GuestDto>> GenerateGuestsForRsvpAsync(int rsvpId);
    Task<List<GuestDto>> GenerateAllGuestsAsync();
    Task<GuestDto?> UpdateGuestAsync(int id, GuestUpdateRequest request);
    Task<bool> UnassignGuestAsync(int id);
    Task DeleteGuestsByRsvpAsync(int rsvpId);
    Task<List<GuestDto>> RegenerateGuestsForRsvpAsync(int rsvpId);
    Task<List<GuestSearchResponseDto>> SearchGuestsAsync(string name);
    Task<List<GuestListItemDto>> ListGuestsAsync();
    Task<GuestPageDto> ListGuestsPagedAsync(GuestListQuery query);
    Task<List<PartyDto>> ListPartiesAsync();
    Task<GuestDto> AddGuestAsync(GuestCreateRequest request);
    Task<bool> DeleteGuestAsync(int id);
    Task<int> BulkAssignAsync(GuestBulkAssignRequest request);
    Task<string> ExportGuestsCsvAsync();
    Task SyncRsvpStatusAsync(int rsvpId);
}
