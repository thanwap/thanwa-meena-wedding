namespace WeddingApi.Dtos;

public record GuestDto(
    int Id,
    int RsvpId,
    int? TableId,
    string Name,
    int SortOrder,
    string RsvpName,
    string? Label,
    /// <summary>Side of the guest's RSVP: "groom", "bride" or null.</summary>
    string? RsvpSide = null);

public record GuestListItemDto(
    int Id,
    int RsvpId,
    int? TableId,
    string Name,
    string? Label,
    int SortOrder,
    string RsvpName,
    string RsvpStatus,
    string? Dietary,
    string? TableName,
    int PartySize);

/// <summary>Table: null or "all", "unassigned", or a table id.</summary>
public record GuestListQuery(int Page = 1, int PageSize = 20, string? Search = null, string? Table = null);

public record GuestStatsDto(int Total, int Seated, int Unassigned);

public record TableSeatsDto(int Id, string Name, int Capacity, int Seated);

/// <summary>One page of guests, plus whole-list stats and seats per table (not affected by the filter).</summary>
public class GuestPageDto : PagedResult<GuestListItemDto>
{
    public GuestStatsDto Stats { get; set; } = new(0, 0, 0);
    public List<TableSeatsDto> Tables { get; set; } = new();
}

public record PartyDto(int RsvpId, string RsvpName, int Size);

/// <summary>Adds a companion to an RSVP; the name is generated, Label is the optional real name.</summary>
public record GuestCreateRequest(int RsvpId, string? Label);

public record GuestBulkAssignRequest(List<int> GuestIds, int? TableId);

public record WeddingTableDto(
    int Id,
    string Name,
    int Capacity,
    string Shape,
    double PositionX,
    double PositionY,
    List<GuestDto> Guests);

public record SeatingOverviewDto(
    List<WeddingTableDto> Tables,
    List<GuestDto> UnassignedGuests);

public record WeddingTableCreateRequest(
    string Name,
    int Capacity,
    string Shape = "circle");

public record WeddingTableUpdateRequest(
    string? Name,
    int? Capacity,
    string? Shape);

public record WeddingTablePositionRequest(
    double PositionX,
    double PositionY);

public record GuestGenerateRequest(int RsvpId);

/// <summary>Null fields are left unchanged; an empty Label clears it.</summary>
public record GuestUpdateRequest(
    string? Name,
    int? TableId,
    string? Label = null);

// Public DTOs (no auth required)
public record TableSearchResultDto(
    string TableName,
    List<string> Guests);

public record GuestSearchResponseDto(
    string GuestName,
    TableSearchResultDto? Table);
