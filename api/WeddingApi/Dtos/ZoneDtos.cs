namespace WeddingApi.Dtos;

public record ZoneDto(int Id, string Name, string? Directions, int TableCount);

public record ZoneRequest(string? Name, string? Directions);
