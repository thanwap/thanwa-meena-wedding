using System.Net;
using System.Net.Http.Json;
using WeddingApi.Dtos;

namespace WeddingApi.IntegrationTests;

/// <summary>Floor elements (stage, speaker…) on the seating chart, against real PostgreSQL.</summary>
public class SeatingElementsApiTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;

    public SeatingElementsApiTests(CustomWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task Element_RoundTrip()
    {
        var label = $"Stage {Guid.NewGuid():N}";
        var res = await _client.PostAsJsonAsync("/api/seating/elements",
            new FloorElementCreateRequest(label, "rectangle", 400, 160, 500, 600));
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var created = (await res.Content.ReadFromJsonAsync<FloorElementDto>())!;

        (await _client.PatchAsJsonAsync($"/api/seating/elements/{created.Id}",
            new FloorElementUpdateRequest(null, "circle", 120, 120))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await _client.PatchAsJsonAsync(
            $"/api/seating/elements/{created.Id}/position", new WeddingTablePositionRequest(10, 20))).StatusCode);

        var overview = await _client.GetFromJsonAsync<SeatingOverviewDto>("/api/seating");
        var element = overview!.Elements!.Single(e => e.Id == created.Id);
        Assert.Equal((label, "circle", 120d, 10d, 20d),
            (element.Label, element.Shape, element.Width, element.PositionX, element.PositionY));
        Assert.DoesNotContain(overview.Tables, t => t.Name == label);

        Assert.Equal(HttpStatusCode.NoContent, (await _client.DeleteAsync($"/api/seating/elements/{created.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.DeleteAsync($"/api/seating/elements/{created.Id}")).StatusCode);
    }

    [Fact]
    public async Task Rectangle_Rotates_AndKeepsIt()
    {
        var res = await _client.PostAsJsonAsync("/api/seating/elements",
            new FloorElementCreateRequest($"Bar {Guid.NewGuid():N}", "rectangle", 300, 80, Rotation: 90));
        var created = (await res.Content.ReadFromJsonAsync<FloorElementDto>())!;
        Assert.Equal(90, created.Rotation);

        var turned = await (await _client.PatchAsJsonAsync($"/api/seating/elements/{created.Id}",
            new FloorElementUpdateRequest(null, null, null, null, -45))).Content.ReadFromJsonAsync<FloorElementDto>();
        Assert.Equal(315, turned!.Rotation);

        var overview = await _client.GetFromJsonAsync<SeatingOverviewDto>("/api/seating");
        Assert.Equal(315, overview!.Elements!.Single(e => e.Id == created.Id).Rotation);
    }

    [Theory]
    [InlineData("", "circle", 100, 100)]
    [InlineData("Speaker", "triangle", 100, 100)]
    [InlineData("Speaker", "circle", 10, 100)]
    [InlineData("Speaker", "circle", 100, 5000)]
    public async Task Create_RejectsBadInput(string label, string shape, double width, double height)
    {
        var res = await _client.PostAsJsonAsync("/api/seating/elements",
            new FloorElementCreateRequest(label, shape, width, height));
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }
}
