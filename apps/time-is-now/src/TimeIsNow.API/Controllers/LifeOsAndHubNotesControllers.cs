using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TimeIsNow.Application.Interfaces.Services;

namespace TimeIsNow.API.Controllers;

[ApiController]
[AllowAnonymous]
[Route("api/lifeos")]
public sealed class LifeOsController(ILifeOsService lifeOs) : ControllerBase
{
    private static IActionResult JsonRes(TinResult r) => new ContentResult
    {
        StatusCode = r.StatusCode,
        ContentType = "application/json; charset=utf-8",
        Content = r.RawJson,
    };

    [HttpGet("state")]
    public async Task<IActionResult> GetState(CancellationToken ct) =>
        JsonRes(await lifeOs.GetStateAsync(ct));

    [HttpPost("checkin")]
    public async Task<IActionResult> UpsertCheckin([FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await lifeOs.UpsertCheckinAsync(body, ct));

    [HttpPost("goals")]
    public async Task<IActionResult> UpsertGoal([FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await lifeOs.UpsertGoalAsync(body, ct));

    [HttpDelete("goals/{id}")]
    public async Task<IActionResult> DeleteGoal(string id, CancellationToken ct) =>
        JsonRes(await lifeOs.DeleteGoalAsync(id, ct));

    [HttpPut("swot/{quarter}")]
    public async Task<IActionResult> UpsertSwot(string quarter, [FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await lifeOs.UpsertSwotAsync(quarter, body, ct));

    [HttpPut("reflection/{monthKey}")]
    public async Task<IActionResult> UpsertReflection(string monthKey, [FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await lifeOs.UpsertReflectionAsync(monthKey, body, ct));

    [HttpPost("vision")]
    public async Task<IActionResult> UpsertVisionTile([FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await lifeOs.UpsertVisionTileAsync(body, ct));

    [HttpPost("vision/{id}/count")]
    public async Task<IActionResult> AdjustVisionDoneCount(string id, [FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await lifeOs.AdjustVisionDoneCountAsync(id, body, ct));

    [HttpDelete("vision/{id}")]
    public async Task<IActionResult> DeleteVisionTile(string id, CancellationToken ct) =>
        JsonRes(await lifeOs.DeleteVisionTileAsync(id, ct));

    [HttpPost("reset")]
    public async Task<IActionResult> Reset(CancellationToken ct) =>
        JsonRes(await lifeOs.ResetAsync(ct));
}

[ApiController]
[AllowAnonymous]
public sealed class HubNotesController(IHubNotesService hubNotes, IConfiguration config) : ControllerBase
{
    private static IActionResult JsonRes(TinResult r) => new ContentResult
    {
        StatusCode = r.StatusCode,
        ContentType = "application/json; charset=utf-8",
        Content = r.RawJson,
    };

    [HttpGet("api/notes")]
    public async Task<IActionResult> GetAll(CancellationToken ct) =>
        JsonRes(await hubNotes.GetAllNotesAsync(ct));

    [HttpGet("api/notes/trash")]
    public async Task<IActionResult> GetTrash(CancellationToken ct) =>
        JsonRes(await hubNotes.GetTrashNotesAsync(ct));

    [HttpPost("api/notes/folders/delete")]
    public async Task<IActionResult> SoftDeleteFolder([FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await hubNotes.SoftDeleteFolderAsync(body, ct));

    [HttpPut("api/notes/{noteId}")]
    public async Task<IActionResult> Upsert(string noteId, [FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await hubNotes.UpsertNoteAsync(noteId, body, ct));

    [HttpDelete("api/notes/{noteId}")]
    public async Task<IActionResult> Delete(string noteId, CancellationToken ct) =>
        JsonRes(await hubNotes.DeleteNoteAsync(noteId, ct));

    [HttpPost("api/notes/{noteId}/restore")]
    public async Task<IActionResult> Restore(string noteId, CancellationToken ct) =>
        JsonRes(await hubNotes.RestoreNoteAsync(noteId, ct));

    [HttpPost("api/images")]
    public async Task<IActionResult> UploadImage([FromBody] JsonElement body, CancellationToken ct)
    {
        var uploadsDir = config["UPLOADS_DIR"] ?? Environment.GetEnvironmentVariable("UPLOADS_DIR") ?? "/uploads";
        return JsonRes(await hubNotes.UploadImageAsync(body, uploadsDir, ct));
    }
}
