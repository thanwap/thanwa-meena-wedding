using System.Net;
using System.Net.Http.Json;
using WeddingApi.Dtos;

namespace WeddingApi.IntegrationTests;

/// <summary>
/// The admin "All Guests" endpoints against real PostgreSQL: list, label, add, delete,
/// bulk assign and CSV export.
/// </summary>
public class SeatingGuestsApiTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;

    public SeatingGuestsApiTests(CustomWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    private async Task<RsvpDto> CreateRsvp(string name, int guests)
    {
        var res = await _client.PostAsJsonAsync("/api/rsvps",
            new RsvpCreateRequest(true, name, guests, null, null, null));
        res.EnsureSuccessStatusCode();
        return (await res.Content.ReadFromJsonAsync<RsvpDto>())!;
    }

    private async Task<List<GuestListItemDto>> GuestsOf(int rsvpId)
    {
        var all = await _client.GetFromJsonAsync<List<GuestListItemDto>>("/api/seating/guests");
        return all!.Where(g => g.RsvpId == rsvpId).OrderBy(g => g.SortOrder).ToList();
    }

    [Fact]
    public async Task Label_Add_Delete_RoundTrip()
    {
        var rsvp = await CreateRsvp("Label Party", 2);
        var guests = await GuestsOf(rsvp.Id);
        Assert.Equal(2, guests.Count);

        var patch = await _client.PatchAsJsonAsync($"/api/seating/guests/{guests[1].Id}",
            new GuestUpdateRequest(null, null, "พี่อ้อม"));
        patch.EnsureSuccessStatusCode();
        var labelled = (await GuestsOf(rsvp.Id))[1];
        Assert.Equal("พี่อ้อม", labelled.Label);
        Assert.Equal(guests[1].Name, labelled.Name);

        var add = await _client.PostAsJsonAsync("/api/seating/guests", new GuestCreateRequest(rsvp.Id, "พี่ต่าย"));
        Assert.Equal(HttpStatusCode.OK, add.StatusCode);
        var added = (await add.Content.ReadFromJsonAsync<GuestDto>())!;
        Assert.Equal("พี่ต่าย", added.Label);
        Assert.Equal(3, (await GuestsOf(rsvp.Id)).Count);

        var del = await _client.DeleteAsync($"/api/seating/guests/{added.Id}");
        Assert.Equal(HttpStatusCode.NoContent, del.StatusCode);
        Assert.Equal(2, (await GuestsOf(rsvp.Id)).Count);

        var rsvpAfter = await _client.GetFromJsonAsync<RsvpDto>($"/api/rsvps/{rsvp.Id}");
        Assert.Equal(2, rsvpAfter!.GuestCount);
    }

    [Fact]
    public async Task Delete_LastGuest_Returns400()
    {
        var rsvp = await CreateRsvp("Solo Party", 1);
        var only = (await GuestsOf(rsvp.Id)).Single();

        var res = await _client.DeleteAsync($"/api/seating/guests/{only.Id}");

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    [Fact]
    public async Task Label_TooLong_Returns400()
    {
        var rsvp = await CreateRsvp("Long Label Party", 1);
        var only = (await GuestsOf(rsvp.Id)).Single();

        var res = await _client.PatchAsJsonAsync($"/api/seating/guests/{only.Id}",
            new GuestUpdateRequest(null, null, new string('a', 101)));

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    [Fact]
    public async Task BulkAssign_SeatsParty_ThenRejectsOverCapacity()
    {
        var tableRes = await _client.PostAsJsonAsync("/api/seating/tables",
            new WeddingTableCreateRequest("Bulk Table", 2));
        var table = (await tableRes.Content.ReadFromJsonAsync<WeddingTableDto>())!;
        var party = await CreateRsvp("Bulk Party", 2);
        var extra = await CreateRsvp("Bulk Extra", 1);
        var ids = (await GuestsOf(party.Id)).Select(g => g.Id).ToList();

        var ok = await _client.PostAsJsonAsync("/api/seating/guests/bulk-assign",
            new GuestBulkAssignRequest(ids, table.Id));
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        Assert.All(await GuestsOf(party.Id), g => Assert.Equal("Bulk Table", g.TableName));
        Assert.All(await GuestsOf(party.Id), g => Assert.Equal("confirmed", g.RsvpStatus));

        var full = await _client.PostAsJsonAsync("/api/seating/guests/bulk-assign",
            new GuestBulkAssignRequest((await GuestsOf(extra.Id)).Select(g => g.Id).ToList(), table.Id));
        Assert.Equal(HttpStatusCode.BadRequest, full.StatusCode);
    }

    [Fact]
    public async Task ExportCsv_StartsWithBom_AndHeader()
    {
        await CreateRsvp("Csv Party", 1);

        var res = await _client.GetAsync("/api/seating/guests/export.csv");

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var bytes = await res.Content.ReadAsByteArrayAsync();
        Assert.Equal(new byte[] { 0xEF, 0xBB, 0xBF }, bytes[..3]);
        var text = System.Text.Encoding.UTF8.GetString(bytes[3..]);
        Assert.StartsWith("Name,Label,Party,Table,Status,Dietary", text);
        Assert.Contains("Csv Party", text);
    }
}
