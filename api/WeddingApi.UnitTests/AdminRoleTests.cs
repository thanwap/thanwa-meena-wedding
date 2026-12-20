using System.Reflection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;
using WeddingApi.Controllers;

namespace WeddingApi.UnitTests;

/// <summary>
/// Viewers are read-only: every admin endpoint that changes data must require
/// super_admin, and gift notices are not visible to viewers at all.
/// </summary>
public class AdminRoleTests
{
    private const string SuperAdmin = "super_admin";

    /// <summary>Signed-in endpoints every admin may call regardless of role.</summary>
    private static readonly HashSet<string> AnyAdminWrites =
    [
        $"{nameof(AuthController)}.{nameof(AuthController.ChangePassword)}",
    ];

    private static IEnumerable<(Type Controller, MethodInfo Action)> Actions() =>
        typeof(Program).Assembly.GetTypes()
            .Where(t => typeof(ControllerBase).IsAssignableFrom(t) && !t.IsAbstract)
            .SelectMany(t => t.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly)
                .Where(m => m.GetCustomAttributes<HttpMethodAttribute>().Any())
                .Select(m => (t, m)));

    private static bool IsAnonymous(Type c, MethodInfo m) =>
        m.GetCustomAttribute<AllowAnonymousAttribute>() is not null
        || c.GetCustomAttribute<AllowAnonymousAttribute>() is not null
        || (m.GetCustomAttribute<AuthorizeAttribute>() is null && c.GetCustomAttribute<AuthorizeAttribute>() is null);

    private static bool RequiresSuperAdmin(Type c, MethodInfo m) =>
        m.GetCustomAttributes<AuthorizeAttribute>().Concat(c.GetCustomAttributes<AuthorizeAttribute>())
            .Any(a => a.Roles?.Split(',').Select(r => r.Trim()).SequenceEqual([SuperAdmin]) == true);

    [Fact]
    public void EveryAdminWrite_RequiresSuperAdmin()
    {
        var writes = Actions()
            .Where(x => x.Action.GetCustomAttributes<HttpMethodAttribute>()
                .SelectMany(a => a.HttpMethods).Any(h => h != "GET"))
            .Where(x => !IsAnonymous(x.Controller, x.Action))
            .Where(x => !AnyAdminWrites.Contains($"{x.Controller.Name}.{x.Action.Name}"))
            .ToList();

        Assert.NotEmpty(writes);
        var open = writes.Where(x => !RequiresSuperAdmin(x.Controller, x.Action))
            .Select(x => $"{x.Controller.Name}.{x.Action.Name}");
        Assert.Empty(open);
    }

    [Fact]
    public void GiftNoticeAdminEndpoints_RequireSuperAdmin()
    {
        var admin = Actions()
            .Where(x => x.Controller == typeof(GiftNoticesController) && !IsAnonymous(x.Controller, x.Action))
            .ToList();

        Assert.Contains(admin, x => x.Action.Name == nameof(GiftNoticesController.List));
        Assert.All(admin, x => Assert.True(RequiresSuperAdmin(x.Controller, x.Action), x.Action.Name));
    }
}
