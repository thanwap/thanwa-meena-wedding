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

    private async Task<GuestPageDto> Page(string query) =>
        (await _client.GetFromJsonAsync<GuestPageDto>($"/api/seating/guests?{query}"))!;

    private async Task<List<GuestListItemDto>> GuestsOf(int rsvpId)
    {
        var page = await Page("pageSize=100&table=all");
        var all = new List<GuestListItemDto>(page.Items);
        for (var p = 2; p <= page.TotalPages; p++)
            all.AddRange((await Page($"page={p}&pageSize=100")).Items);
        return all.Where(g => g.RsvpId == rsvpId).OrderBy(g => g.SortOrder).ToList();
    }

    [Fact]
    public async Task List_PagesSearchesAndFilters_InSql()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var rsvp = await CreateRsvp($"Paged {tag}", 5);
        var table = await (await _client.PostAsJsonAsync("/api/seating/tables",
            new WeddingTableCreateRequest($"Paged table {tag}", 10))).Content.ReadFromJsonAsync<WeddingTableDto>();
        var guests = await GuestsOf(rsvp.Id);
        (await _client.PostAsJsonAsync("/api/seating/guests/bulk-assign",
            new GuestBulkAssignRequest(guests.Take(2).Select(g => g.Id).ToList(), table!.Id))).EnsureSuccessStatusCode();

        var first = await Page($"search=PAGED%20{tag}&pageSize=2");
        var last = await Page($"search=paged%20{tag}&pageSize=2&page=3");
        Assert.Equal(5, first.TotalCount);
        Assert.Equal(3, first.TotalPages);
        Assert.Equal([1, 2], first.Items.Select(g => g.SortOrder));
        Assert.Equal([5], last.Items.Select(g => g.SortOrder));
        Assert.All(first.Items, g => Assert.Equal(5, g.PartySize));

        var atTable = await Page($"table={table.Id}");
        Assert.Equal(2, atTable.TotalCount);
        Assert.Equal(2, atTable.Tables.Single(t => t.Id == table.Id).Seated);
        var unassigned = await Page($"search=paged%20{tag}&table=unassigned");
        Assert.Equal(3, unassigned.TotalCount);
        Assert.Equal(first.Stats.Seated + first.Stats.Unassigned, first.Stats.Total);
    }

    [Fact]
    public async Task TableSearch_ReturnsTableWithMates_AndUnseatedGuests()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var rsvp = await CreateRsvp($"Find {tag}", 3);
        var mate = await CreateRsvp($"Mate {tag[..4]}", 1);
        var table = await (await _client.PostAsJsonAsync("/api/seating/tables",
            new WeddingTableCreateRequest($"Find table {tag}", 10))).Content.ReadFromJsonAsync<WeddingTableDto>();
        var guests = await GuestsOf(rsvp.Id);
        var mates = await GuestsOf(mate.Id);
        (await _client.PostAsJsonAsync("/api/seating/guests/bulk-assign",
            new GuestBulkAssignRequest([guests[0].Id, guests[1].Id, mates[0].Id], table!.Id))).EnsureSuccessStatusCode();

        var hits = await _client.GetFromJsonAsync<List<GuestSearchResponseDto>>($"/api/table/search?name=FIND%20{tag}");

        Assert.Equal(guests.Select(g => g.Name), hits!.Select(h => h.GuestName));
        Assert.Equal(table.Name, hits![0].Table!.TableName);
        Assert.Equal([guests[0].Name, guests[1].Name, mates[0].Name], hits[0].Table!.Guests);
        Assert.Null(hits[2].Table);

        var byTable = await _client.GetFromJsonAsync<List<GuestSearchResponseDto>>($"/api/table/search?name=find%20table%20{tag}");
        var tableHit = Assert.Single(byTable!);
        Assert.Null(tableHit.GuestName);
        Assert.Equal(hits[0].Table!.Guests, tableHit.Table!.Guests);
    }

    [Theory]
    [InlineData("5", HttpStatusCode.OK)]
    [InlineData("a", HttpStatusCode.BadRequest)]
    public async Task TableSearch_AcceptsASingleDigitOnly(string name, HttpStatusCode expected) =>
        Assert.Equal(expected, (await _client.GetAsync($"/api/table/search?name={name}")).StatusCode);

    [Fact]
    public async Task Parties_ListsAttendingRsvps_WithSize()
    {
        var rsvp = await CreateRsvp($"Party {Guid.NewGuid():N}", 3);

        var parties = await _client.GetFromJsonAsync<List<PartyDto>>("/api/seating/guests/parties");

        Assert.Equal(3, parties!.Single(p => p.RsvpId == rsvp.Id).Size);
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
        Assert.StartsWith("Name,Label,Party,Table,Zone,Status,Dietary", text);
        Assert.Contains("Csv Party", text);
    }
}
