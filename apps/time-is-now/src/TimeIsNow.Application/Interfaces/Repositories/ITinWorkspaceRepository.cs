using System.Text.Json;

namespace TimeIsNow.Application.Interfaces.Repositories;

public interface ITinWorkspaceRepository
{
    Task<string> GetOverviewJsonAsync(int userId, string todayIso, string scheduleDateIso, CancellationToken ct = default);
    Task<string> GetScheduleForDateJsonAsync(int userId, string targetDateIso, CancellationToken ct = default);

    Task<string> CreateScheduleAsync(int userId, string title, string category, string startTime, string endTime, string recurrence, short[]? daysOfWeek, string? specificDate, string notes, CancellationToken ct = default);
    Task UpdateScheduleAsync(int userId, int id, string title, string category, string startTime, string endTime, string recurrence, short[]? daysOfWeek, string? specificDate, string notes, CancellationToken ct = default);
    Task OverrideScheduleDayAsync(int userId, int id, string targetDate, string title, string category, string startTime, string endTime, string notes, CancellationToken ct = default);
    Task ResetScheduleDayAsync(int userId, string targetDate, CancellationToken ct = default);
    Task SetScheduleStatusAsync(int userId, int id, string logDate, string status, CancellationToken ct = default);
    Task DeleteScheduleAsync(int userId, int id, CancellationToken ct = default);

    Task<string> CreateTodoAsync(int userId, string category, string title, string priority, string? dueDate, CancellationToken ct = default);
    Task SetTodoDoneAsync(int userId, int id, bool isDone, CancellationToken ct = default);
    Task DeleteTodoAsync(int userId, int id, CancellationToken ct = default);

    Task<string> CreateHabitAsync(int userId, string category, string title, CancellationToken ct = default);
    Task ToggleHabitAsync(int userId, int id, string logDate, bool done, CancellationToken ct = default);
    Task DeleteHabitAsync(int userId, int id, CancellationToken ct = default);

    Task<string> CreateGoalAsync(int userId, string category, string title, int progressPct, CancellationToken ct = default);
    Task UpdateGoalProgressAsync(int userId, int id, int progressPct, CancellationToken ct = default);
    Task DeleteGoalAsync(int userId, int id, CancellationToken ct = default);

    Task<string> CreateFinanceAsync(int userId, string category, string kind, decimal amount, string label, string entryDate, CancellationToken ct = default);
    Task DeleteFinanceAsync(int userId, int id, CancellationToken ct = default);

    Task<string> CreateJournalAsync(int userId, string entryDate, string title, string content, int? mood, int? energy, string cardColor, CancellationToken ct = default);
    Task UpdateJournalAsync(int userId, int id, string? title, string? content, string? entryDate, bool hasMood, int? mood, bool hasEnergy, int? energy, string? cardColor, bool? isFavorite, CancellationToken ct = default);
    Task DeleteJournalAsync(int userId, int id, CancellationToken ct = default);

    Task<string> CreateSparkAsync(int userId, string insight, string takeaway, string source, string sourceUrl, string lens, int importance, CancellationToken ct = default);
    Task UpdateSparkAsync(int userId, int id, int? importance, bool recalled, string? recallDate, string? insight, string? takeaway, string? source, string? sourceUrl, string? lens, bool? archived, CancellationToken ct = default);
    Task DeleteSparkAsync(int userId, int id, CancellationToken ct = default);

    Task<string> CreateYesLogAsync(int userId, string what, string category, string feeling, string entryDate, CancellationToken ct = default);
    Task DeleteYesLogAsync(int userId, int id, CancellationToken ct = default);

    Task<string> CreateProtocolAsync(int userId, string title, string source, string sourceUrl, int durationDays, string startDate, string accent, string stepsJson, int? sparkId, CancellationToken ct = default);
    Task UpdateProtocolAsync(int userId, int id, string? title, string? source, string? sourceUrl, int? durationDays, string? accent, string? stepsJson, string? status, CancellationToken ct = default);
    Task ToggleProtocolStepAsync(int userId, int id, string logDate, string stepId, bool done, CancellationToken ct = default);
    Task DeleteProtocolAsync(int userId, int id, CancellationToken ct = default);
}
