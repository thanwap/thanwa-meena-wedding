namespace WeddingApi.Entities;

/// <summary>Admin-editable key/value setting (e.g. side colours).</summary>
public class AppSetting
{
    public string Key { get; set; } = string.Empty;
    public string Value { get; set; } = string.Empty;
    public DateTime UpdatedAt { get; set; }
}
