namespace WeddingApi.Entities;

/// <summary>A guest's note about a gift transfer: who it is from and when it was sent.</summary>
public class GiftNotice
{
    public Guid Id { get; set; }
    public string Giver { get; set; } = string.Empty;
    public DateTime TransferredAt { get; set; }
    public decimal? Amount { get; set; }
    /// <summary>Object path in the private "slips" bucket; null when no slip was sent or it was deleted.</summary>
    public string? SlipPath { get; set; }
    public bool Verified { get; set; }
    /// <summary><see cref="GiftTypes.Transfer"/> or <see cref="GiftTypes.Cash"/>.</summary>
    public string Type { get; set; } = GiftTypes.Transfer;
    /// <summary>Where to post a souvenir (name, address, phone) in the guest's own words; null when not given.</summary>
    public string? SouvenirAddress { get; set; }
    public DateTime CreatedAt { get; set; }
}

public static class GiftTypes
{
    public const string Transfer = "transfer";
    public const string Cash = "cash";

    public static bool IsValid(string? type) => type is Transfer or Cash;
}
