using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
using TimeIsNow.Application.Interfaces.Repositories;
using TimeIsNow.Application.Interfaces.Services;

namespace TimeIsNow.Application.Services;

public sealed partial class TinWorkspaceService(ITinWorkspaceRepository repo) : ITinWorkspaceService
{
    private static readonly string[] ValidLenses = ["Mindset", "Engineering", "Health", "People", "Idea"];
    private static readonly string[] ValidJournalColors = ["amber", "sage", "sky", "lavender", "peach", "rose"];
    private static readonly Dictionary<string, short[]?> RecurrenceDays = new(StringComparer.OrdinalIgnoreCase)
    {
        ["daily"] = [1, 2, 3, 4, 5, 6, 7],
        ["weekdays"] = [1, 2, 3, 4, 5],
        ["weekends"] = [6, 7],
        ["mon_wed"] = [1, 3],
        ["tue_thu"] = [2, 4],
        ["mon"] = [1],
        ["tue"] = [2],
        ["wed"] = [3],
        ["thu"] = [4],
        ["fri"] = [5],
        ["sat"] = [6],
        ["sun"] = [7],
        ["once"] = null,
    };

    [GeneratedRegex(@"^([01]\d|2[0-3]):([0-5]\d)$")]
    private static partial Regex TimeRegex();

    [GeneratedRegex(@"^\d{4}-\d{2}-\d{2}$")]
    private static partial Regex DateRegex();

    private static string OkJson => "{\"ok\":true}";
    private static TinResult Bad(string msg) => new(400, JsonSerializer.Serialize(new { error = msg }));

    private static string CleanDate(string? raw)
    {
        var s = (raw ?? "").Trim();
        return DateRegex().IsMatch(s) ? s : DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");
    }

    private static string Str(JsonElement body, string key, string fallback = "")
    {
        if (body.ValueKind == JsonValueKind.Object && body.TryGetProperty(key, out var prop))
        {
            return prop.ValueKind switch
            {
                JsonValueKind.String => (prop.GetString() ?? "").Trim(),
                JsonValueKind.Number => prop.GetRawText(),
                JsonValueKind.True => "true",
                JsonValueKind.False => "false",
                _ => fallback,
            };
        }
        return fallback;
    }

    private static bool HasProp(JsonElement body, string key) =>
        body.ValueKind == JsonValueKind.Object && body.TryGetProperty(key, out _);

    private static int? NullableInt(JsonElement body, string key)
    {
        if (body.ValueKind != JsonValueKind.Object || !body.TryGetProperty(key, out var prop)) return null;
        if (prop.ValueKind == JsonValueKind.Number && prop.TryGetInt32(out var n)) return n;
        if (prop.ValueKind == JsonValueKind.String && int.TryParse(prop.GetString(), out var s)) return s;
        return null;
    }

    private static bool Bool(JsonElement body, string key)
    {
        if (body.ValueKind != JsonValueKind.Object || !body.TryGetProperty(key, out var prop)) return false;
        return prop.ValueKind == JsonValueKind.True ||
               (prop.ValueKind == JsonValueKind.String && bool.TryParse(prop.GetString(), out var b) && b);
    }

    private static decimal DecimalVal(JsonElement body, string key)
    {
        if (body.ValueKind != JsonValueKind.Object || !body.TryGetProperty(key, out var prop)) return 0m;
        if (prop.ValueKind == JsonValueKind.Number && prop.TryGetDecimal(out var d)) return d;
        if (prop.ValueKind == JsonValueKind.String && decimal.TryParse(prop.GetString(), out var s)) return s;
        return 0m;
    }

    private static (bool Ok, string Error, string Title, string Category, string Start, string End, string Recurrence, short[]? Days, string? SpecificDate, string Notes)
        ValidateSchedule(JsonElement body, string fallbackDate, bool forceOnce = false)
    {
        var title = Str(body, "title");
        if (string.IsNullOrEmpty(title)) return (false, "Enter a title for this time block.", "", "", "", "", "", null, null, "");

        var start = Str(body, "start_time");
        var end = Str(body, "end_time");
        if (start.Length > 5) start = start[..5];
        if (end.Length > 5) end = end[..5];
        if (!TimeRegex().IsMatch(start) || !TimeRegex().IsMatch(end))
            return (false, "Choose valid start and end times (HH:MM).", "", "", "", "", "", null, null, "");
        if (start == end)
            return (false, "Start and end times cannot be identical.", "", "", "", "", "", null, null, "");

        var cat = Str(body, "category", "Focus");
        if (string.IsNullOrEmpty(cat)) cat = "Focus";

        var rec = forceOnce ? "once" : Str(body, "recurrence", "daily").ToLowerInvariant();
        if (!RecurrenceDays.ContainsKey(rec) && rec != "custom") rec = "daily";

        short[]? days = null;
        if (rec != "once")
        {
            if (body.ValueKind == JsonValueKind.Object && body.TryGetProperty("days_of_week", out var daysProp) && daysProp.ValueKind == JsonValueKind.Array)
            {
                var parsed = daysProp.EnumerateArray()
                    .Where(x => x.ValueKind == JsonValueKind.Number && x.TryGetInt16(out var d) && d >= 1 && d <= 7)
                    .Select(x => x.GetInt16())
                    .Distinct()
                    .OrderBy(x => x)
                    .ToArray();
                if (parsed.Length > 0) days = parsed;
            }
            days ??= RecurrenceDays.GetValueOrDefault(rec, [1, 2, 3, 4, 5, 6, 7]);
        }

        string? specDate = rec == "once" ? CleanDate(Str(body, "specific_date", fallbackDate)) : null;
        var notes = Str(body, "notes");
        return (true, "", title, cat, start, end, rec, days, specDate, notes);
    }

    public async Task<TinResult> GetOverviewAsync(int userId, string? targetDate, string? todayOverride, CancellationToken ct = default)
    {
        var today = CleanDate(todayOverride);
        var schedDate = CleanDate(string.IsNullOrWhiteSpace(targetDate) ? today : targetDate);
        return new TinResult(200, await repo.GetOverviewJsonAsync(userId, today, schedDate, ct));
    }

    public async Task<TinResult> GetScheduleForDateAsync(int userId, string? targetDate, CancellationToken ct = default) =>
        new(200, await repo.GetScheduleForDateJsonAsync(userId, CleanDate(targetDate), ct));

    public async Task<TinResult> CreateScheduleAsync(int userId, JsonElement body, CancellationToken ct = default)
    {
        var v = ValidateSchedule(body, CleanDate(Str(body, "today")));
        if (!v.Ok) return Bad(v.Error);
        var row = await repo.CreateScheduleAsync(userId, v.Title, v.Category, v.Start, v.End, v.Recurrence, v.Days, v.SpecificDate, v.Notes, ct);
        return new TinResult(201, row);
    }

    public async Task<TinResult> UpdateScheduleAsync(int userId, int id, JsonElement body, CancellationToken ct = default)
    {
        var v = ValidateSchedule(body, CleanDate(Str(body, "today")));
        if (!v.Ok) return Bad(v.Error);
        await repo.UpdateScheduleAsync(userId, id, v.Title, v.Category, v.Start, v.End, v.Recurrence, v.Days, v.SpecificDate, v.Notes, ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> OverrideScheduleDayAsync(int userId, int id, JsonElement body, CancellationToken ct = default)
    {
        var target = CleanDate(Str(body, "date"));
        var v = ValidateSchedule(body, target, forceOnce: true);
        if (!v.Ok) return Bad(v.Error);
        await repo.OverrideScheduleDayAsync(userId, id, target, v.Title, v.Category, v.Start, v.End, v.Notes, ct);
        return new TinResult(201, OkJson);
    }

    public async Task<TinResult> ResetScheduleDayAsync(int userId, JsonElement body, CancellationToken ct = default)
    {
        await repo.ResetScheduleDayAsync(userId, CleanDate(Str(body, "date")), ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> SetScheduleStatusAsync(int userId, int id, JsonElement body, CancellationToken ct = default)
    {
        var status = Str(body, "status", "planned").ToLowerInvariant();
        if (status is not ("planned" or "done" or "skipped")) return Bad("Invalid schedule status.");
        await repo.SetScheduleStatusAsync(userId, id, CleanDate(Str(body, "date")), status, ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> DeleteScheduleAsync(int userId, int id, CancellationToken ct = default)
    {
        await repo.DeleteScheduleAsync(userId, id, ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> CreateTodoAsync(int userId, JsonElement body, CancellationToken ct = default)
    {
        var title = Str(body, "title");
        if (string.IsNullOrEmpty(title)) return Bad("Title required");
        var cat = Str(body, "category", "Personal");
        var prio = Str(body, "priority", "Medium");
        if (prio is not ("High" or "Medium" or "Low")) prio = "Medium";
        var rawDue = Str(body, "due_date");
        var due = DateRegex().IsMatch(rawDue) ? rawDue : null;
        return new TinResult(201, await repo.CreateTodoAsync(userId, string.IsNullOrEmpty(cat) ? "Personal" : cat, title, prio, due, ct));
    }

    public async Task<TinResult> UpdateTodoAsync(int userId, int id, JsonElement body, CancellationToken ct = default)
    {
        await repo.SetTodoDoneAsync(userId, id, Bool(body, "is_done"), ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> DeleteTodoAsync(int userId, int id, CancellationToken ct = default)
    {
        await repo.DeleteTodoAsync(userId, id, ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> CreateHabitAsync(int userId, JsonElement body, CancellationToken ct = default)
    {
        var title = Str(body, "title");
        if (string.IsNullOrEmpty(title)) return Bad("Title required");
        var cat = Str(body, "category", "Personal");
        return new TinResult(201, await repo.CreateHabitAsync(userId, string.IsNullOrEmpty(cat) ? "Personal" : cat, title, ct));
    }

    public async Task<TinResult> ToggleHabitAsync(int userId, int id, JsonElement body, CancellationToken ct = default)
    {
        await repo.ToggleHabitAsync(userId, id, CleanDate(Str(body, "date")), Bool(body, "done"), ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> DeleteHabitAsync(int userId, int id, CancellationToken ct = default)
    {
        await repo.DeleteHabitAsync(userId, id, ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> CreateGoalAsync(int userId, JsonElement body, CancellationToken ct = default)
    {
        var title = Str(body, "title");
        if (string.IsNullOrEmpty(title)) return Bad("Title required");
        var cat = Str(body, "category", "Personal");
        var pct = Math.Clamp(NullableInt(body, "progress_pct") ?? 0, 0, 100);
        return new TinResult(201, await repo.CreateGoalAsync(userId, string.IsNullOrEmpty(cat) ? "Personal" : cat, title, pct, ct));
    }

    public async Task<TinResult> UpdateGoalAsync(int userId, int id, JsonElement body, CancellationToken ct = default)
    {
        var pct = Math.Clamp(NullableInt(body, "progress_pct") ?? 0, 0, 100);
        await repo.UpdateGoalProgressAsync(userId, id, pct, ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> DeleteGoalAsync(int userId, int id, CancellationToken ct = default)
    {
        await repo.DeleteGoalAsync(userId, id, ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> CreateFinanceAsync(int userId, JsonElement body, CancellationToken ct = default)
    {
        var amount = DecimalVal(body, "amount");
        if (amount <= 0) return Bad("Amount must be > 0");
        var kind = Str(body, "kind") == "income" ? "income" : "expense";
        var cat = Str(body, "category", "Personal");
        var label = Str(body, "label");
        var edate = CleanDate(Str(body, "entry_date"));
        return new TinResult(201, await repo.CreateFinanceAsync(userId, string.IsNullOrEmpty(cat) ? "Personal" : cat, kind, amount, label, edate, ct));
    }

    public async Task<TinResult> DeleteFinanceAsync(int userId, int id, CancellationToken ct = default)
    {
        await repo.DeleteFinanceAsync(userId, id, ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> CreateJournalAsync(int userId, JsonElement body, CancellationToken ct = default)
    {
        var content = Str(body, "content");
        if (string.IsNullOrEmpty(content)) return Bad("Write something before saving.");
        var title = Str(body, "title");
        if (string.IsNullOrEmpty(title)) title = "Untitled Entry";
        var edate = CleanDate(Str(body, "entry_date", Str(body, "today")));
        var mood = NullableInt(body, "mood");
        var energy = NullableInt(body, "energy");
        var color = Str(body, "card_color").ToLowerInvariant();
        if (!ValidJournalColors.Contains(color))
            color = ValidJournalColors[RandomNumberGenerator.GetInt32(ValidJournalColors.Length)];
        return new TinResult(201, await repo.CreateJournalAsync(userId, edate, title, content, mood, energy, color, ct));
    }

    public async Task<TinResult> UpdateJournalAsync(int userId, int id, JsonElement body, CancellationToken ct = default)
    {
        string? title = HasProp(body, "title") ? (string.IsNullOrEmpty(Str(body, "title")) ? "Untitled Entry" : Str(body, "title")) : null;
        string? content = null;
        if (HasProp(body, "content"))
        {
            content = Str(body, "content");
            if (string.IsNullOrEmpty(content)) return Bad("Content cannot be empty.");
        }
        string? edate = HasProp(body, "entry_date") && !string.IsNullOrEmpty(Str(body, "entry_date")) ? CleanDate(Str(body, "entry_date")) : null;
        var hasMood = HasProp(body, "mood");
        var hasEnergy = HasProp(body, "energy");
        string? color = null;
        if (HasProp(body, "card_color"))
        {
            var c = Str(body, "card_color").ToLowerInvariant();
            if (ValidJournalColors.Contains(c)) color = c;
        }
        bool? isFav = HasProp(body, "is_favorite") ? Bool(body, "is_favorite") : null;
        await repo.UpdateJournalAsync(userId, id, title, content, edate, hasMood, NullableInt(body, "mood"), hasEnergy, NullableInt(body, "energy"), color, isFav, ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> DeleteJournalAsync(int userId, int id, CancellationToken ct = default)
    {
        await repo.DeleteJournalAsync(userId, id, ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> CreateSparkAsync(int userId, JsonElement body, CancellationToken ct = default)
    {
        var insight = Str(body, "insight");
        if (string.IsNullOrEmpty(insight)) return Bad("Write the thought or insight first.");
        var takeaway = Str(body, "takeaway");
        var source = Str(body, "source");
        var sourceUrl = Str(body, "source_url");
        var lens = Str(body, "lens", "Mindset");
        if (!ValidLenses.Contains(lens)) lens = "Mindset";
        var imp = Math.Clamp(NullableInt(body, "importance") ?? 7, 1, 10);
        return new TinResult(201, await repo.CreateSparkAsync(userId, insight, takeaway, source, sourceUrl, lens, imp, ct));
    }

    public async Task<TinResult> UpdateSparkAsync(int userId, int id, JsonElement body, CancellationToken ct = default)
    {
        int? imp = HasProp(body, "importance") ? Math.Clamp(NullableInt(body, "importance") ?? 7, 1, 10) : null;
        var recalled = Bool(body, "recalled");
        var recallDate = recalled ? CleanDate(Str(body, "today")) : null;
        string? insight = null;
        if (HasProp(body, "insight"))
        {
            insight = Str(body, "insight");
            if (string.IsNullOrEmpty(insight)) return Bad("Insight cannot be empty.");
        }
        string? takeaway = HasProp(body, "takeaway") ? Str(body, "takeaway") : null;
        string? source = HasProp(body, "source") ? Str(body, "source") : null;
        string? sourceUrl = HasProp(body, "source_url") ? Str(body, "source_url") : null;
        string? lens = null;
        if (HasProp(body, "lens"))
        {
            var l = Str(body, "lens", "Mindset");
            lens = ValidLenses.Contains(l) ? l : "Mindset";
        }
        bool? archived = HasProp(body, "archived") ? Bool(body, "archived") : null;
        await repo.UpdateSparkAsync(userId, id, imp, recalled, recallDate, insight, takeaway, source, sourceUrl, lens, archived, ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> DeleteSparkAsync(int userId, int id, CancellationToken ct = default)
    {
        await repo.DeleteSparkAsync(userId, id, ct);
        return new TinResult(200, OkJson);
    }

    private static readonly HashSet<string> ValidYesCategories = new(StringComparer.Ordinal)
        { "Social", "New", "Discomfort", "Spontaneous" };

    private static readonly HashSet<string> ValidProtocolAccents = new(StringComparer.Ordinal)
        { "emerald", "coral", "sky", "violet", "amber", "lime" };

    private static readonly HashSet<string> ValidProtocolStatuses = new(StringComparer.Ordinal)
        { "active", "paused", "completed", "archived" };

    private static string NormalizeStepsJson(JsonElement body)
    {
        var list = new List<object>();
        if (body.TryGetProperty("steps", out var prop) && prop.ValueKind == JsonValueKind.Array)
        {
            var idx = 1;
            foreach (var item in prop.EnumerateArray())
            {
                string label = item.ValueKind == JsonValueKind.String
                    ? (item.GetString() ?? "").Trim()
                    : (item.ValueKind == JsonValueKind.Object && item.TryGetProperty("label", out var lp) && lp.ValueKind == JsonValueKind.String
                        ? (lp.GetString() ?? "").Trim()
                        : "");
                if (string.IsNullOrWhiteSpace(label)) continue;
                string stepId = item.ValueKind == JsonValueKind.Object && item.TryGetProperty("id", out var ip) && ip.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(ip.GetString())
                    ? ip.GetString()!.Trim()
                    : $"s{idx}";
                list.Add(new { id = stepId, label });
                idx++;
                if (list.Count >= 8) break;
            }
        }
        return JsonSerializer.Serialize(list);
    }

    public async Task<TinResult> CreateYesLogAsync(int userId, JsonElement body, CancellationToken ct = default)
    {
        var what = Str(body, "what");
        if (string.IsNullOrEmpty(what)) return Bad("Write what you said YES to.");
        var category = Str(body, "category", "Social");
        if (!ValidYesCategories.Contains(category)) category = "Social";
        var feeling = Str(body, "feeling");
        var entryDate = CleanDate(Str(body, "entry_date")) ?? DateTime.UtcNow.ToString("yyyy-MM-dd");
        return new TinResult(201, await repo.CreateYesLogAsync(userId, what, category, feeling, entryDate, ct));
    }

    public async Task<TinResult> DeleteYesLogAsync(int userId, int id, CancellationToken ct = default)
    {
        await repo.DeleteYesLogAsync(userId, id, ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> CreateProtocolAsync(int userId, JsonElement body, CancellationToken ct = default)
    {
        var title = Str(body, "title");
        if (string.IsNullOrEmpty(title)) return Bad("Protocol title is required.");
        var source = Str(body, "source");
        var sourceUrl = Str(body, "source_url");
        var durationDays = Math.Clamp(NullableInt(body, "duration_days") ?? 14, 1, 365);
        var startDate = CleanDate(Str(body, "start_date")) ?? DateTime.UtcNow.ToString("yyyy-MM-dd");
        var accent = Str(body, "accent", "emerald");
        if (!ValidProtocolAccents.Contains(accent)) accent = "emerald";
        var stepsJson = NormalizeStepsJson(body);
        var sparkId = NullableInt(body, "spark_id");
        return new TinResult(201, await repo.CreateProtocolAsync(userId, title, source, sourceUrl, durationDays, startDate, accent, stepsJson, sparkId, ct));
    }

    public async Task<TinResult> UpdateProtocolAsync(int userId, int id, JsonElement body, CancellationToken ct = default)
    {
        string? title = HasProp(body, "title") ? Str(body, "title") : null;
        if (title is not null && string.IsNullOrEmpty(title)) return Bad("Title cannot be empty.");
        string? source = HasProp(body, "source") ? Str(body, "source") : null;
        string? sourceUrl = HasProp(body, "source_url") ? Str(body, "source_url") : null;
        int? durationDays = HasProp(body, "duration_days") ? Math.Clamp(NullableInt(body, "duration_days") ?? 14, 1, 365) : null;
        string? accent = HasProp(body, "accent") ? Str(body, "accent", "emerald") : null;
        if (accent is not null && !ValidProtocolAccents.Contains(accent)) accent = "emerald";
        string? stepsJson = HasProp(body, "steps") ? NormalizeStepsJson(body) : null;
        string? status = HasProp(body, "status") ? Str(body, "status", "active") : null;
        if (status is not null && !ValidProtocolStatuses.Contains(status)) status = "active";
        await repo.UpdateProtocolAsync(userId, id, title, source, sourceUrl, durationDays, accent, stepsJson, status, ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> ToggleProtocolStepAsync(int userId, int id, JsonElement body, CancellationToken ct = default)
    {
        var stepId = Str(body, "step_id");
        if (string.IsNullOrEmpty(stepId)) return Bad("step_id is required.");
        var logDate = CleanDate(Str(body, "log_date")) ?? DateTime.UtcNow.ToString("yyyy-MM-dd");
        var done = Bool(body, "done");
        await repo.ToggleProtocolStepAsync(userId, id, logDate, stepId, done, ct);
        return new TinResult(200, OkJson);
    }

    public async Task<TinResult> DeleteProtocolAsync(int userId, int id, CancellationToken ct = default)
    {
        await repo.DeleteProtocolAsync(userId, id, ct);
        return new TinResult(200, OkJson);
    }
}
