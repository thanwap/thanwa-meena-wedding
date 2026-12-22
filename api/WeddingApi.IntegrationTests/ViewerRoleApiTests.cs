using System.Net;
using System.Net.Http.Json;

namespace WeddingApi.IntegrationTests;

/// <summary>A viewer can read admin data but not change it, and cannot see gift notices.</summary>
public class ViewerRoleApiTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _viewer;

    public ViewerRoleApiTests(CustomWebApplicationFactory factory)
    {
        _viewer = factory.CreateClient();
        _viewer.DefaultRequestHeaders.Add(TestAuthHandler.RoleHeader, "viewer");
    }

    [Theory]
    [InlineData("/api/rsvps")]
    [InlineData("/api/rsvps/stats")]
    [InlineData("/api/seating")]
    [InlineData("/api/seating/guests")]
    [InlineData("/api/zones")]
    [InlineData("/api/guestbook/admin")]
    [InlineData("/api/photos/admin")]
    public async Task Viewer_CanRead(string path)
    {
        var res = await _viewer.GetAsync(path);
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
    }

    [Theory]
    [InlineData("/api/gift-notices")]
    [InlineData("/api/gift-notices/export.csv")]
    [InlineData("/api/auth/users")]
    public async Task Viewer_CannotReadSuperAdminData(string path)
    {
        var res = await _viewer.GetAsync(path);
        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
    }

    [Theory]
    [InlineData("POST", "/api/rsvps/admin")]
    [InlineData("PATCH", "/api/rsvps/1")]
    [InlineData("DELETE", "/api/rsvps/1")]
    [InlineData("POST", "/api/seating/tables")]
    [InlineData("DELETE", "/api/seating/tables/1")]
    [InlineData("POST", "/api/seating/tables/bulk-zone")]
    [InlineData("POST", "/api/zones")]
    [InlineData("PUT", "/api/zones/1")]
    [InlineData("DELETE", "/api/zones/1")]
    [InlineData("PATCH", "/api/seating/guests/1")]
    [InlineData("DELETE", "/api/guestbook/1")]
    [InlineData("DELETE", "/api/photos/admin/bulk")]
    [InlineData("PUT", "/api/prewedding-photos/order")]
    [InlineData("DELETE", "/api/prewedding-photos/00000000-0000-0000-0000-000000000001")]
    [InlineData("POST", "/api/gift-notices/manual")]
    [InlineData("PUT", "/api/settings/side-colors")]
    public async Task Viewer_CannotWrite(string method, string path)
    {
        var req = new HttpRequestMessage(new HttpMethod(method), path) { Content = JsonContent.Create(new { }) };
        var res = await _viewer.SendAsync(req);
        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
    }
}
