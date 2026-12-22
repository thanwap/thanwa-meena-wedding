using System.Net;
using System.Net.Http.Json;
using WeddingApi.Dtos;

namespace WeddingApi.IntegrationTests;

/// <summary>Zones and the tables in them, against real PostgreSQL.</summary>
public class ZonesApiTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;

    public ZonesApiTests(CustomWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task Zone_RoundTrip_ShowsInPublicSearch_AndDeletingKeepsTheTable()
    {
        var name = $"Z{Guid.NewGuid():N}";
        var created = await _client.PostAsJsonAsync("/api/zones", new ZoneRequest(name, "ซ้ายเวที"));
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var zone = (await created.Content.ReadFromJsonAsync<ZoneDto>())!;
        Assert.Equal(HttpStatusCode.BadRequest,
            (await _client.PostAsJsonAsync("/api/zones", new ZoneRequest(name.ToUpper(), null))).StatusCode);

        var table = (await (await _client.PostAsJsonAsync("/api/seating/tables",
            new WeddingTableCreateRequest($"T{name}", 8))).Content.ReadFromJsonAsync<WeddingTableDto>())!;
        (await _client.PostAsJsonAsync("/api/seating/tables/bulk-zone",
            new TableBulkZoneRequest([table.Id], zone.Id))).EnsureSuccessStatusCode();

        var guest = $"G{Guid.NewGuid():N}";
        (await _client.PostAsJsonAsync("/api/rsvps",
            new RsvpCreateRequest(true, guest, 1, null, null, null))).EnsureSuccessStatusCode();
        var page = (await _client.GetFromJsonAsync<GuestPageDto>($"/api/seating/guests?search={guest}"))!;
        (await _client.PostAsJsonAsync("/api/seating/guests/bulk-assign",
            new GuestBulkAssignRequest([page.Items.Single().Id], table.Id))).EnsureSuccessStatusCode();

        var hit = (await _client.GetFromJsonAsync<List<GuestSearchResponseDto>>($"/api/table/search?name={guest}"))!.Single();
        Assert.Equal((name, "ซ้ายเวที"), (hit.Table!.ZoneName, hit.Table.ZoneDirections));

        Assert.Equal(HttpStatusCode.NoContent, (await _client.DeleteAsync($"/api/zones/{zone.Id}")).StatusCode);
        hit = (await _client.GetFromJsonAsync<List<GuestSearchResponseDto>>($"/api/table/search?name={guest}"))!.Single();
        Assert.Equal(table.Name, hit.Table!.TableName);
        Assert.Null(hit.Table.ZoneName);
    }
}
