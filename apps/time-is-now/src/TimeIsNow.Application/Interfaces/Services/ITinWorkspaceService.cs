using System.Text.Json;

namespace TimeIsNow.Application.Interfaces.Services;

public sealed record TinResult(int StatusCode, string RawJson);

public interface ITinWorkspaceService
{
    Task<TinResult> GetOverviewAsync(int userId, string? targetDate, string? todayOverride, CancellationToken ct = default);
    Task<TinResult> GetScheduleForDateAsync(int userId, string? targetDate, CancellationToken ct = default);

    Task<TinResult> CreateScheduleAsync(int userId, JsonElement body, CancellationToken ct = default);
    Task<TinResult> UpdateScheduleAsync(int userId, int id, JsonElement body, CancellationToken ct = default);
    Task<TinResult> OverrideScheduleDayAsync(int userId, int id, JsonElement body, CancellationToken ct = default);
    Task<TinResult> ResetScheduleDayAsync(int userId, JsonElement body, CancellationToken ct = default);
    Task<TinResult> SetScheduleStatusAsync(int userId, int id, JsonElement body, CancellationToken ct = default);
    Task<TinResult> DeleteScheduleAsync(int userId, int id, CancellationToken ct = default);

    Task<TinResult> CreateTodoAsync(int userId, JsonElement body, CancellationToken ct = default);
    Task<TinResult> UpdateTodoAsync(int userId, int id, JsonElement body, CancellationToken ct = default);
    Task<TinResult> DeleteTodoAsync(int userId, int id, CancellationToken ct = default);

    Task<TinResult> CreateHabitAsync(int userId, JsonElement body, CancellationToken ct = default);
    Task<TinResult> ToggleHabitAsync(int userId, int id, JsonElement body, CancellationToken ct = default);
    Task<TinResult> DeleteHabitAsync(int userId, int id, CancellationToken ct = default);

    Task<TinResult> CreateGoalAsync(int userId, JsonElement body, CancellationToken ct = default);
    Task<TinResult> UpdateGoalAsync(int userId, int id, JsonElement body, CancellationToken ct = default);
    Task<TinResult> DeleteGoalAsync(int userId, int id, CancellationToken ct = default);

    Task<TinResult> CreateFinanceAsync(int userId, JsonElement body, CancellationToken ct = default);
    Task<TinResult> DeleteFinanceAsync(int userId, int id, CancellationToken ct = default);

    Task<TinResult> CreateJournalAsync(int userId, JsonElement body, CancellationToken ct = default);
    Task<TinResult> UpdateJournalAsync(int userId, int id, JsonElement body, CancellationToken ct = default);
    Task<TinResult> DeleteJournalAsync(int userId, int id, CancellationToken ct = default);

    Task<TinResult> CreateSparkAsync(int userId, JsonElement body, CancellationToken ct = default);
    Task<TinResult> UpdateSparkAsync(int userId, int id, JsonElement body, CancellationToken ct = default);
    Task<TinResult> DeleteSparkAsync(int userId, int id, CancellationToken ct = default);

    Task<TinResult> CreateYesLogAsync(int userId, JsonElement body, CancellationToken ct = default);
    Task<TinResult> DeleteYesLogAsync(int userId, int id, CancellationToken ct = default);

    Task<TinResult> CreateProtocolAsync(int userId, JsonElement body, CancellationToken ct = default);
    Task<TinResult> UpdateProtocolAsync(int userId, int id, JsonElement body, CancellationToken ct = default);
    Task<TinResult> ToggleProtocolStepAsync(int userId, int id, JsonElement body, CancellationToken ct = default);
    Task<TinResult> DeleteProtocolAsync(int userId, int id, CancellationToken ct = default);
}
