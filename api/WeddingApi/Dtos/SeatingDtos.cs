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
    int PartySize,
    string? ZoneName = null);

/// <summary>Table: null or "all", "unassigned", or a table id.</summary>
public record GuestListQuery(int Page = 1, int PageSize = 20, string? Search = null, string? Table = null);

public record GuestStatsDto(int Total, int Seated, int Unassigned);

public record TableSeatsDto(int Id, string Name, int Capacity, int Seated, string? ZoneName = null);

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
    List<GuestDto> Guests,
    int? ZoneId = null,
    string? ZoneName = null);

/// <summary>Puts several tables in one zone; a null ZoneId takes them out of theirs.</summary>
public record TableBulkZoneRequest(List<int> TableIds, int? ZoneId);

public record SeatingOverviewDto(
    List<WeddingTableDto> Tables,
    List<GuestDto> UnassignedGuests,
    List<FloorElementDto>? Elements = null,
    List<ZoneDto>? Zones = null);

/// <summary>Non-table shape on the chart (stage, speaker…).</summary>
public record FloorElementDto(
    int Id,
    string Label,
    string Shape,
    double PositionX,
    double PositionY,
    double Width,
    double Height,
    double Rotation = 0);

/// <summary>Position is optional; the element goes to (100, 100) without one.</summary>
public record FloorElementCreateRequest(
    string Label,
    string Shape,
    double Width,
    double Height,
    double? PositionX = null,
    double? PositionY = null,
    double? Rotation = null);

/// <summary>Null fields are left unchanged.</summary>
public record FloorElementUpdateRequest(
    string? Label,
    string? Shape,
    double? Width,
    double? Height,
    double? Rotation = null);

public record WeddingTableCreateRequest(
    string Name,
    int Capacity,
    string Shape = "circle");

/// <summary>Null fields are left unchanged; ZoneId 0 takes the table out of its zone.</summary>
public record WeddingTableUpdateRequest(
    string? Name,
    int? Capacity,
    string? Shape,
    int? ZoneId = null);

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
    List<string> Guests,
    string? ZoneName = null,
    string? ZoneDirections = null);

/// <summary>GuestName is null when the search matched the table itself, not a guest.</summary>
public record GuestSearchResponseDto(
    string? GuestName,
    TableSearchResultDto? Table);
