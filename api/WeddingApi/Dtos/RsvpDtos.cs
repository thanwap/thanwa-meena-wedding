namespace WeddingApi.Dtos;

public record RsvpCreateRequest(
    bool Attending,
    string Name,
    int GuestCount,
    string? Dietary,
    string? Message,
    string? HpWebsite);

public record AdminRsvpCreateRequest(
    bool Attending,
    string Name,
    int GuestCount,
    string? Dietary,
    string? Message,
    string Status,
    string? Side = null);

public record RsvpUpdateRequest(string Status);

public record RsvpUpdateGuestCountRequest(int GuestCount);

public record BatchUpdateStatusRequest(List<int> Ids, string Status);

public record BatchDeleteRequest(List<int> Ids);

/// <summary>Side is "groom", "bride" or null (clears it).</summary>
public record RsvpUpdateSideRequest(string? Side);

public record BatchUpdateSideRequest(List<int> Ids, string? Side);

public record RsvpDto(
    int Id,
    bool Attending,
    string Name,
    int GuestCount,
    string? Dietary,
    string? Message,
    string Status,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    /// <summary>Real name an admin gave the RSVP's own guest (SortOrder 1); null if none.</summary>
    string? RealName = null,
    /// <summary>"groom", "bride" or null when not set.</summary>
    string? Side = null);

public record RsvpStatsDto(
    int Total,
    int Attending,
    int Declining,
    int TotalGuests,
    int ConfirmedGuests,
    int Pending,
    int Confirmed,
    int Cancelled);
