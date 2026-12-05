namespace WeddingApi.Dtos;

public record GuestDto(
    int Id,
    int RsvpId,
    int? TableId,
    string Name,
    int SortOrder,
    string RsvpName,
    string? Label);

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
    string? TableName);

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
