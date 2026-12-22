namespace WeddingApi.Entities;

/// <summary>A named area of the venue that tables stand in.</summary>
public class Zone
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    /// <summary>How to walk there, shown to guests on the public table search.</summary>
    public string? Directions { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }

    public ICollection<WeddingTable> Tables { get; set; } = new List<WeddingTable>();
}
