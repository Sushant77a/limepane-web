using System.Text.Json;
using System.Text.RegularExpressions;
using TimeIsNow.Application.Interfaces.Repositories;
using TimeIsNow.Application.Interfaces.Services;

namespace TimeIsNow.Application.Services;

public sealed partial class LifeOsService(ILifeOsRepository repo) : ILifeOsService
{
    [GeneratedRegex(@"^\d{4}-\d{2}-\d{2}$")]
    private static partial Regex DateRegex();

    [GeneratedRegex(@"^[a-zA-Z0-9_-]{1,80}$")]
    private static partial Regex IdRegex();

    [GeneratedRegex(@"^\d{4}-Q[1-4]$")]
    private static partial Regex QuarterRegex();

    [GeneratedRegex(@"^\d{4}-\d{2}$")]
    private static partial Regex MonthRegex();

    private static TinResult Bad(string msg) => new(400, JsonSerializer.Serialize(new { error = msg }));

    private static string Str(JsonElement body, string key, string fallback = "") =>
        body.ValueKind == JsonValueKind.Object && body.TryGetProperty(key, out var p) && p.ValueKind == JsonValueKind.String
            ? (p.GetString() ?? "").Trim()
            : fallback;

    public async Task<TinResult> GetStateAsync(CancellationToken ct = default) =>
        new(200, await repo.GetStateJsonAsync(ct));

    public async Task<TinResult> UpsertCheckinAsync(JsonElement body, CancellationToken ct = default)
    {
        var cid = Str(body, "id");
        if (string.IsNullOrEmpty(cid)) cid = $"chk_{Guid.NewGuid():N}"[..14];
        var date = Str(body, "date");
        if (!DateRegex().IsMatch(date)) return Bad("Invalid date (YYYY-MM-DD required)");
        var monthKey = date[..7];

        var scores = new Dictionary<string, int>();
        if (body.ValueKind == JsonValueKind.Object && body.TryGetProperty("scores", out var sp) && sp.ValueKind == JsonValueKind.Object)
        {
            foreach (var prop in sp.EnumerateObject())
            {
                if (prop.Value.ValueKind == JsonValueKind.Number && prop.Value.TryGetInt32(out var v))
                    scores[prop.Name] = Math.Clamp(v, 0, 100);
            }
        }
        var win = Str(body, "win");
        var blocker = Str(body, "blocker");
        await repo.UpsertCheckinAsync(cid, date, monthKey, JsonSerializer.Serialize(scores), win, blocker, ct);
        var stateJson = await repo.GetStateJsonAsync(ct);
        return new TinResult(200, $"{{\"ok\":true,\"id\":{JsonSerializer.Serialize(cid)},\"state\":{stateJson}}}");
    }

    public async Task<TinResult> UpsertGoalAsync(JsonElement body, CancellationToken ct = default)
    {
        var gid = Str(body, "id");
        if (string.IsNullOrEmpty(gid)) gid = $"goal_{Guid.NewGuid():N}"[..15];
        var title = Str(body, "title");
        if (string.IsNullOrEmpty(title)) return Bad("Goal title is required");
        var areaId = Str(body, "areaId", "learning");
        if (string.IsNullOrEmpty(areaId)) areaId = "learning";
        var quarter = Str(body, "quarter", "2026-Q4");
        if (string.IsNullOrEmpty(quarter)) quarter = "2026-Q4";

        var progress = 0;
        if (body.TryGetProperty("progress", out var pp) && pp.ValueKind == JsonValueKind.Number && pp.TryGetInt32(out var pv))
            progress = Math.Clamp(pv, 0, 100);
        var completed = (body.TryGetProperty("completed", out var cp) && cp.ValueKind == JsonValueKind.True) || progress >= 100;
        if (completed) progress = 100;

        await repo.UpsertGoalAsync(gid, title, areaId, quarter, progress, completed, ct);
        var stateJson = await repo.GetStateJsonAsync(ct);
        return new TinResult(200, $"{{\"ok\":true,\"id\":{JsonSerializer.Serialize(gid)},\"state\":{stateJson}}}");
    }

    public async Task<TinResult> DeleteGoalAsync(string id, CancellationToken ct = default)
    {
        if (!IdRegex().IsMatch(id)) return Bad("Invalid goal id");
        await repo.DeleteGoalAsync(id, ct);
        var stateJson = await repo.GetStateJsonAsync(ct);
        return new TinResult(200, $"{{\"ok\":true,\"state\":{stateJson}}}");
    }

    public async Task<TinResult> UpsertSwotAsync(string quarter, JsonElement body, CancellationToken ct = default)
    {
        if (!QuarterRegex().IsMatch(quarter)) return Bad("Invalid quarter (e.g. 2026-Q4)");
        static string CleanList(JsonElement el, string key)
        {
            var list = new List<string>();
            if (el.ValueKind == JsonValueKind.Object && el.TryGetProperty(key, out var arr) && arr.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in arr.EnumerateArray())
                {
                    var s = (item.ValueKind == JsonValueKind.String ? item.GetString() : item.GetRawText())?.Trim();
                    if (!string.IsNullOrEmpty(s)) list.Add(s);
                }
            }
            return JsonSerializer.Serialize(list);
        }

        await repo.UpsertSwotAsync(
            quarter,
            CleanList(body, "strengths"),
            CleanList(body, "weaknesses"),
            CleanList(body, "opportunities"),
            CleanList(body, "threats"),
            ct);
        var stateJson = await repo.GetStateJsonAsync(ct);
        return new TinResult(200, $"{{\"ok\":true,\"state\":{stateJson}}}");
    }

    public async Task<TinResult> UpsertReflectionAsync(string monthKey, JsonElement body, CancellationToken ct = default)
    {
        if (!MonthRegex().IsMatch(monthKey)) return Bad("Invalid monthKey (YYYY-MM)");
        await repo.UpsertReflectionAsync(monthKey, Str(body, "topWin"), Str(body, "keyLesson"), Str(body, "nextFocus"), ct);
        var stateJson = await repo.GetStateJsonAsync(ct);
        return new TinResult(200, $"{{\"ok\":true,\"state\":{stateJson}}}");
    }

    private static readonly HashSet<string> ValidPillars = new(StringComparer.OrdinalIgnoreCase)
        { "career", "health", "wealth", "experiences", "craft", "people" };

    private static readonly HashSet<string> ValidVisionQuarters = new(StringComparer.OrdinalIgnoreCase)
        { "All Year", "Q1", "Q2", "Q3", "Q4" };

    private static readonly HashSet<string> ValidVisionStatuses = new(StringComparer.OrdinalIgnoreCase)
        { "dreaming", "in_motion", "achieved" };

    public async Task<TinResult> UpsertVisionTileAsync(JsonElement body, CancellationToken ct = default)
    {
        var vid = Str(body, "id");
        if (string.IsNullOrEmpty(vid)) vid = $"vis_{Guid.NewGuid():N}"[..14];
        else if (!IdRegex().IsMatch(vid)) return Bad("Invalid vision tile id");

        var title = Str(body, "title");
        if (string.IsNullOrEmpty(title)) return Bad("Vision tile title is required");

        var year = 2027;
        if (body.ValueKind == JsonValueKind.Object && body.TryGetProperty("year", out var yp) && yp.ValueKind == JsonValueKind.Number && yp.TryGetInt32(out var yv))
            year = Math.Clamp(yv, 2020, 2100);

        var subtitle = Str(body, "subtitle");
        var pillar = Str(body, "pillar", "career").ToLowerInvariant();
        if (!ValidPillars.Contains(pillar)) pillar = "career";

        var quarter = Str(body, "quarter", "All Year");
        if (!ValidVisionQuarters.Contains(quarter)) quarter = "All Year";

        var status = Str(body, "status", "dreaming").ToLowerInvariant();
        if (!ValidVisionStatuses.Contains(status)) status = "dreaming";

        var imageUrl = Str(body, "imageUrl");
        if (!string.IsNullOrEmpty(imageUrl) &&
            !imageUrl.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase) &&
            !imageUrl.StartsWith("https://", StringComparison.OrdinalIgnoreCase) &&
            !imageUrl.StartsWith("http://", StringComparison.OrdinalIgnoreCase))
        {
            imageUrl = "";
        }

        var featured = body.ValueKind == JsonValueKind.Object && body.TryGetProperty("featured", out var fp) && fp.ValueKind == JsonValueKind.True;
        var sortOrder = 0;
        if (body.ValueKind == JsonValueKind.Object && body.TryGetProperty("sortOrder", out var sp) && sp.ValueKind == JsonValueKind.Number && sp.TryGetInt32(out var sv))
            sortOrder = sv;

        int? doneCount = null;
        if (body.ValueKind == JsonValueKind.Object && body.TryGetProperty("doneCount", out var dcp) && dcp.ValueKind == JsonValueKind.Number && dcp.TryGetInt32(out var dcv))
            doneCount = Math.Max(0, dcv);

        await repo.UpsertVisionTileAsync(vid, year, title, subtitle, pillar, quarter, status, imageUrl, featured, sortOrder, doneCount, ct);
        var stateJson = await repo.GetStateJsonAsync(ct);
        return new TinResult(200, $"{{\"ok\":true,\"id\":{JsonSerializer.Serialize(vid)},\"state\":{stateJson}}}");
    }

    public async Task<TinResult> AdjustVisionDoneCountAsync(string id, JsonElement body, CancellationToken ct = default)
    {
        if (!IdRegex().IsMatch(id)) return Bad("Invalid vision tile id");
        var delta = 1;
        if (body.ValueKind == JsonValueKind.Object && body.TryGetProperty("delta", out var dp) && dp.ValueKind == JsonValueKind.Number && dp.TryGetInt32(out var dv))
            delta = Math.Clamp(dv, -10, 10);
        await repo.AdjustVisionDoneCountAsync(id, delta, ct);
        var stateJson = await repo.GetStateJsonAsync(ct);
        return new TinResult(200, $"{{\"ok\":true,\"state\":{stateJson}}}");
    }

    public async Task<TinResult> DeleteVisionTileAsync(string id, CancellationToken ct = default)
    {
        if (!IdRegex().IsMatch(id)) return Bad("Invalid vision tile id");
        await repo.DeleteVisionTileAsync(id, ct);
        var stateJson = await repo.GetStateJsonAsync(ct);
        return new TinResult(200, $"{{\"ok\":true,\"state\":{stateJson}}}");
    }

    public async Task<TinResult> ResetAsync(CancellationToken ct = default)
    {
        await repo.ResetAllAsync(ct);
        var stateJson = await repo.GetStateJsonAsync(ct);
        return new TinResult(200, $"{{\"ok\":true,\"state\":{stateJson}}}");
    }
}

public sealed partial class HubNotesService(IHubNotesRepository repo) : IHubNotesService
{
    private static readonly Dictionary<string, string> MimeExt = new(StringComparer.OrdinalIgnoreCase)
    {
        ["image/png"] = ".png",
        ["image/jpeg"] = ".jpg",
        ["image/jpg"] = ".jpg",
        ["image/webp"] = ".webp",
        ["image/gif"] = ".gif",
        ["image/svg+xml"] = ".svg",
    };

    [GeneratedRegex(@"^[a-zA-Z0-9_-]{1,80}$")]
    private static partial Regex NoteIdRegex();

    [GeneratedRegex(@"^data:(image/[a-zA-Z0-9.+-]+);base64,(.+)$", RegexOptions.Singleline)]
    private static partial Regex DataUrlRegex();

    private static TinResult Bad(string msg, int code = 400) => new(code, JsonSerializer.Serialize(new { error = msg }));

    private static string Str(JsonElement body, string key, string fallback = "") =>
        body.ValueKind == JsonValueKind.Object && body.TryGetProperty(key, out var p) && p.ValueKind == JsonValueKind.String
            ? (p.GetString() ?? fallback)
            : fallback;

    public async Task<TinResult> GetAllNotesAsync(CancellationToken ct = default) =>
        new(200, await repo.GetAllNotesJsonAsync(ct));

    public async Task<TinResult> GetTrashNotesAsync(CancellationToken ct = default) =>
        new(200, await repo.GetTrashNotesJsonAsync(ct));

    public async Task<TinResult> UpsertNoteAsync(string noteId, JsonElement body, CancellationToken ct = default)
    {
        if (!NoteIdRegex().IsMatch(noteId)) return Bad("Invalid note id");
        var title = Str(body, "title", "Untitled");
        var folder = Str(body, "folder", "Inbox");
        var vault = Str(body, "vault", "Personal").Trim();
        if (string.IsNullOrEmpty(vault)) vault = "Personal";
        var content = Str(body, "content", "");
        var html = Str(body, "html", "");
        var tagsJson = "[]";
        if (body.ValueKind == JsonValueKind.Object && body.TryGetProperty("tags", out var tp) && tp.ValueKind == JsonValueKind.Array)
            tagsJson = tp.GetRawText();

        await repo.UpsertNoteAsync(noteId, title, folder, vault, content, html, tagsJson, ct);
        return new TinResult(200, JsonSerializer.Serialize(new { ok = true, id = noteId }));
    }

    public async Task<TinResult> DeleteNoteAsync(string noteId, CancellationToken ct = default)
    {
        if (!NoteIdRegex().IsMatch(noteId)) return Bad("Invalid note id");
        await repo.DeleteNoteAsync(noteId, ct);
        return new TinResult(200, "{\"ok\":true,\"softDeleted\":true}");
    }

    public async Task<TinResult> RestoreNoteAsync(string noteId, CancellationToken ct = default)
    {
        if (!NoteIdRegex().IsMatch(noteId)) return Bad("Invalid note id");
        await repo.RestoreNoteAsync(noteId, ct);
        return new TinResult(200, "{\"ok\":true,\"restored\":true}");
    }

    public async Task<TinResult> SoftDeleteFolderAsync(JsonElement body, CancellationToken ct = default)
    {
        var folder = Str(body, "folder").Trim();
        if (string.IsNullOrEmpty(folder)) return Bad("Folder path is required");
        var vault = Str(body, "vault").Trim();
        var count = await repo.SoftDeleteFolderAsync(folder, string.IsNullOrEmpty(vault) ? null : vault, ct);
        return new TinResult(200, JsonSerializer.Serialize(new { ok = true, softDeleted = true, affected = count }));
    }

    public async Task<TinResult> UploadImageAsync(JsonElement body, string uploadsDir, CancellationToken ct = default)
    {
        var dataUrl = Str(body, "dataUrl");
        var fileName = Path.GetFileName(Str(body, "fileName", "image.png"));
        var noteId = body.ValueKind == JsonValueKind.Object && body.TryGetProperty("noteId", out var np) && np.ValueKind == JsonValueKind.String
            ? np.GetString()
            : null;

        var m = DataUrlRegex().Match(dataUrl);
        if (!m.Success) return Bad("Expected base64 image dataUrl");

        var mimeType = m.Groups[1].Value.ToLowerInvariant();
        byte[] rawBytes;
        try
        {
            rawBytes = Convert.FromBase64String(m.Groups[2].Value);
        }
        catch
        {
            return Bad("Invalid base64 image payload");
        }

        if (rawBytes.Length > 15 * 1024 * 1024) return Bad("Image too large (max 15 MB)", 413);

        var ext = MimeExt.GetValueOrDefault(mimeType, ".png");
        var imgId = Guid.NewGuid().ToString();
        var storedName = $"{imgId}{ext}";
        Directory.CreateDirectory(uploadsDir);
        await File.WriteAllBytesAsync(Path.Combine(uploadsDir, storedName), rawBytes, ct);

        var urlPath = $"/uploads/{storedName}";
        await repo.InsertImageRecordAsync(imgId, noteId, fileName, storedName, urlPath, mimeType, rawBytes.Length, ct);
        return new TinResult(201, JsonSerializer.Serialize(new { id = imgId, url = urlPath, fileName, size = rawBytes.Length }));
    }
}
