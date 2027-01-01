using System.Text.Json;
using TimeIsNow.Application.Interfaces.Services;

namespace TimeIsNow.Application.Interfaces.Repositories;

public interface ILifeOsRepository
{
    Task<string> GetStateJsonAsync(CancellationToken ct = default);
    Task UpsertCheckinAsync(string id, string date, string monthKey, string scoresJson, string win, string blocker, CancellationToken ct = default);
    Task UpsertGoalAsync(string id, string title, string areaId, string quarter, int progress, bool completed, CancellationToken ct = default);
    Task DeleteGoalAsync(string id, CancellationToken ct = default);
    Task UpsertSwotAsync(string quarter, string strengthsJson, string weaknessesJson, string opportunitiesJson, string threatsJson, CancellationToken ct = default);
    Task UpsertReflectionAsync(string monthKey, string topWin, string keyLesson, string nextFocus, CancellationToken ct = default);
    Task UpsertVisionTileAsync(string id, int year, string title, string subtitle, string pillar, string quarter, string status, string imageUrl, bool featured, int sortOrder, int? doneCount = null, CancellationToken ct = default);
    Task AdjustVisionDoneCountAsync(string id, int delta, CancellationToken ct = default);
    Task DeleteVisionTileAsync(string id, CancellationToken ct = default);
    Task ResetAllAsync(CancellationToken ct = default);
}

public interface IHubNotesRepository
{
    Task<string> GetAllNotesJsonAsync(CancellationToken ct = default);
    Task<string> GetTrashNotesJsonAsync(CancellationToken ct = default);
    Task UpsertNoteAsync(string id, string title, string folder, string vault, string contentMd, string contentHtml, string tagsJson, CancellationToken ct = default);
    Task DeleteNoteAsync(string id, CancellationToken ct = default);
    Task RestoreNoteAsync(string id, CancellationToken ct = default);
    Task<int> SoftDeleteFolderAsync(string folderPath, string? vault = null, CancellationToken ct = default);
    Task InsertImageRecordAsync(string id, string? noteId, string fileName, string storedName, string urlPath, string mimeType, int sizeBytes, CancellationToken ct = default);
}
