namespace WeddingApi.Entities;

/// <summary>
/// A non-table shape on the seating chart (stage, speaker, bar…): label only, no seats.
/// </summary>
public class FloorElement
{
    public int Id { get; set; }
    public string Label { get; set; } = string.Empty;
    public string Shape { get; set; } = "rectangle";
    public double PositionX { get; set; }
    public double PositionY { get; set; }
    public double Width { get; set; }
    public double Height { get; set; }
    /// <summary>Degrees clockwise around the centre, 0–359. Rectangles only; circles stay 0.</summary>
    public double Rotation { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
