namespace WeddingApi.Entities;

public class Rsvp
{
    public int Id { get; set; }
    public bool Attending { get; set; }
    public string Name { get; set; } = string.Empty;
    public int GuestCount { get; set; }
    public string? Dietary { get; set; }
    public string? Message { get; set; }
    public string Status { get; set; } = "pending";
    /// <summary>Whose guest this party is: <see cref="RsvpSides"/>; null until an admin sets it.</summary>
    public string? Side { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public DateTime? DeletedAt { get; set; }

    public ICollection<Guest> Guests { get; set; } = new List<Guest>();
}

public static class RsvpSides
{
    public const string Groom = "groom";
    public const string Bride = "bride";

    public static bool IsValid(string? side) => side is null or Groom or Bride;
}
