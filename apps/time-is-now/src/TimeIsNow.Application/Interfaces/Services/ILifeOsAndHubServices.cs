using System.Text.Json;

namespace TimeIsNow.Application.Interfaces.Services;

public interface ILifeOsService
{
    Task<TinResult> GetStateAsync(CancellationToken ct = default);
    Task<TinResult> UpsertCheckinAsync(JsonElement body, CancellationToken ct = default);
    Task<TinResult> UpsertGoalAsync(JsonElement body, CancellationToken ct = default);
    Task<TinResult> DeleteGoalAsync(string id, CancellationToken ct = default);
    Task<TinResult> UpsertSwotAsync(string quarter, JsonElement body, CancellationToken ct = default);
    Task<TinResult> UpsertReflectionAsync(string monthKey, JsonElement body, CancellationToken ct = default);
    Task<TinResult> UpsertVisionTileAsync(JsonElement body, CancellationToken ct = default);
    Task<TinResult> AdjustVisionDoneCountAsync(string id, JsonElement body, CancellationToken ct = default);
    Task<TinResult> DeleteVisionTileAsync(string id, CancellationToken ct = default);
    Task<TinResult> ResetAsync(CancellationToken ct = default);
}

public interface IHubNotesService
{
    Task<TinResult> GetAllNotesAsync(CancellationToken ct = default);
    Task<TinResult> GetTrashNotesAsync(CancellationToken ct = default);
    Task<TinResult> UpsertNoteAsync(string noteId, JsonElement body, CancellationToken ct = default);
    Task<TinResult> DeleteNoteAsync(string noteId, CancellationToken ct = default);
    Task<TinResult> RestoreNoteAsync(string noteId, CancellationToken ct = default);
    Task<TinResult> SoftDeleteFolderAsync(JsonElement body, CancellationToken ct = default);
    Task<TinResult> UploadImageAsync(JsonElement body, string uploadsDir, CancellationToken ct = default);
}
