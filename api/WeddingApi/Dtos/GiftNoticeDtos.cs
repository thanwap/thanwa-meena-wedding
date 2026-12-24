namespace WeddingApi.Dtos;

public record GiftNoticeCreateRequest(
    string? Giver,
    DateTimeOffset? TransferredAt,
    decimal? Amount,
    Guid? SlipId,
    string? SouvenirAddress = null);

/// <summary>An admin's own entry — cash in an envelope, or a transfer nobody sent a notice for.</summary>
public record GiftNoticeManualCreateRequest(
    string? Giver,
    decimal? Amount,
    string? Type,
    /// <summary>Omitted = now.</summary>
    DateTimeOffset? TransferredAt,
    /// <summary>Omitted = true: the admin is entering money they already have.</summary>
    bool? Verified);

/// <summary><paramref name="Type"/> omitted keeps the current type.</summary>
public record GiftNoticeUpdateRequest(decimal? Amount, bool Verified, string? Type = null);

public record GiftSlipDto(Guid SlipId);

public record GiftNoticeDto(
    Guid Id,
    string Giver,
    DateTime TransferredAt,
    decimal? Amount,
    bool HasSlip,
    /// <summary>Short-lived signed URL — admin responses only</summary>
    string? SlipUrl,
    bool Verified,
    DateTime CreatedAt,
    string Type,
    string? SouvenirAddress
);

/// <summary>Whole-list figures for the cards above the table, not just the page shown.</summary>
public record GiftNoticeSummaryDto(
    int VerifiedCount,
    decimal VerifiedTotal,
    int SlipCount,
    decimal VerifiedTransferTotal = 0,
    decimal VerifiedCashTotal = 0);

public class GiftNoticePageDto : PagedResult<GiftNoticeDto>
{
    public GiftNoticeSummaryDto Summary { get; set; } = new(0, 0, 0, 0, 0);
}
