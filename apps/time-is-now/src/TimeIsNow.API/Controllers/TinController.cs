using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TimeIsNow.Application.Interfaces.Services;

namespace TimeIsNow.API.Controllers;

[ApiController]
[AllowAnonymous]
[Route("api/tin")]
public sealed class TinController(ITinWorkspaceService tin) : ControllerBase
{
    private int ResolveUserId()
    {
        if (Request.Headers.TryGetValue("X-User-Id", out var hv) && int.TryParse(hv.FirstOrDefault(), out var uid) && uid > 0)
            return uid;
        var sub = User.FindFirst("sub")?.Value;
        if (int.TryParse(sub, out var authUid) && authUid > 0)
            return authUid;
        return 1;
    }

    private IActionResult JsonRes(TinResult r) => new ContentResult
    {
        StatusCode = r.StatusCode,
        ContentType = "application/json; charset=utf-8",
        Content = r.RawJson,
    };

    [HttpGet("overview")]
    public async Task<IActionResult> Overview([FromQuery] string? date, [FromQuery] string? today, CancellationToken ct) =>
        JsonRes(await tin.GetOverviewAsync(ResolveUserId(), date, today, ct));

    [HttpGet("schedule")]
    public async Task<IActionResult> GetSchedule([FromQuery] string? date, CancellationToken ct) =>
        JsonRes(await tin.GetScheduleForDateAsync(ResolveUserId(), date, ct));

    [HttpPost("schedule")]
    public async Task<IActionResult> CreateSchedule([FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.CreateScheduleAsync(ResolveUserId(), body, ct));

    [HttpPost("schedule/reset-day")]
    public async Task<IActionResult> ResetScheduleDay([FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.ResetScheduleDayAsync(ResolveUserId(), body, ct));

    [HttpPost("schedule/{id:int}/override-day")]
    public async Task<IActionResult> OverrideScheduleDay(int id, [FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.OverrideScheduleDayAsync(ResolveUserId(), id, body, ct));

    [HttpPost("schedule/{id:int}/status")]
    public async Task<IActionResult> SetScheduleStatus(int id, [FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.SetScheduleStatusAsync(ResolveUserId(), id, body, ct));

    [HttpPatch("schedule/{id:int}")]
    public async Task<IActionResult> UpdateSchedule(int id, [FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.UpdateScheduleAsync(ResolveUserId(), id, body, ct));

    [HttpDelete("schedule/{id:int}")]
    public async Task<IActionResult> DeleteSchedule(int id, CancellationToken ct) =>
        JsonRes(await tin.DeleteScheduleAsync(ResolveUserId(), id, ct));

    [HttpPost("todos")]
    public async Task<IActionResult> CreateTodo([FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.CreateTodoAsync(ResolveUserId(), body, ct));

    [HttpPatch("todos/{id:int}")]
    public async Task<IActionResult> UpdateTodo(int id, [FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.UpdateTodoAsync(ResolveUserId(), id, body, ct));

    [HttpDelete("todos/{id:int}")]
    public async Task<IActionResult> DeleteTodo(int id, CancellationToken ct) =>
        JsonRes(await tin.DeleteTodoAsync(ResolveUserId(), id, ct));

    [HttpPost("habits")]
    public async Task<IActionResult> CreateHabit([FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.CreateHabitAsync(ResolveUserId(), body, ct));

    [HttpPost("habits/{id:int}/toggle")]
    public async Task<IActionResult> ToggleHabit(int id, [FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.ToggleHabitAsync(ResolveUserId(), id, body, ct));

    [HttpDelete("habits/{id:int}")]
    public async Task<IActionResult> DeleteHabit(int id, CancellationToken ct) =>
        JsonRes(await tin.DeleteHabitAsync(ResolveUserId(), id, ct));

    [HttpPost("goals")]
    public async Task<IActionResult> CreateGoal([FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.CreateGoalAsync(ResolveUserId(), body, ct));

    [HttpPatch("goals/{id:int}")]
    public async Task<IActionResult> UpdateGoal(int id, [FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.UpdateGoalAsync(ResolveUserId(), id, body, ct));

    [HttpDelete("goals/{id:int}")]
    public async Task<IActionResult> DeleteGoal(int id, CancellationToken ct) =>
        JsonRes(await tin.DeleteGoalAsync(ResolveUserId(), id, ct));

    [HttpPost("finance")]
    public async Task<IActionResult> CreateFinance([FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.CreateFinanceAsync(ResolveUserId(), body, ct));

    [HttpDelete("finance/{id:int}")]
    public async Task<IActionResult> DeleteFinance(int id, CancellationToken ct) =>
        JsonRes(await tin.DeleteFinanceAsync(ResolveUserId(), id, ct));

    [HttpPost("journal")]
    public async Task<IActionResult> CreateJournal([FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.CreateJournalAsync(ResolveUserId(), body, ct));

    [HttpPatch("journal/{id:int}")]
    public async Task<IActionResult> UpdateJournal(int id, [FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.UpdateJournalAsync(ResolveUserId(), id, body, ct));

    [HttpDelete("journal/{id:int}")]
    public async Task<IActionResult> DeleteJournal(int id, CancellationToken ct) =>
        JsonRes(await tin.DeleteJournalAsync(ResolveUserId(), id, ct));

    [HttpPost("sparks")]
    public async Task<IActionResult> CreateSpark([FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.CreateSparkAsync(ResolveUserId(), body, ct));

    [HttpPatch("sparks/{id:int}")]
    public async Task<IActionResult> UpdateSpark(int id, [FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.UpdateSparkAsync(ResolveUserId(), id, body, ct));

    [HttpDelete("sparks/{id:int}")]
    public async Task<IActionResult> DeleteSpark(int id, CancellationToken ct) =>
        JsonRes(await tin.DeleteSparkAsync(ResolveUserId(), id, ct));

    [HttpPost("yes-logs")]
    public async Task<IActionResult> CreateYesLog([FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.CreateYesLogAsync(ResolveUserId(), body, ct));

    [HttpDelete("yes-logs/{id:int}")]
    public async Task<IActionResult> DeleteYesLog(int id, CancellationToken ct) =>
        JsonRes(await tin.DeleteYesLogAsync(ResolveUserId(), id, ct));

    [HttpPost("protocols")]
    public async Task<IActionResult> CreateProtocol([FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.CreateProtocolAsync(ResolveUserId(), body, ct));

    [HttpPatch("protocols/{id:int}")]
    public async Task<IActionResult> UpdateProtocol(int id, [FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.UpdateProtocolAsync(ResolveUserId(), id, body, ct));

    [HttpPost("protocols/{id:int}/toggle")]
    public async Task<IActionResult> ToggleProtocolStep(int id, [FromBody] JsonElement body, CancellationToken ct) =>
        JsonRes(await tin.ToggleProtocolStepAsync(ResolveUserId(), id, body, ct));

    [HttpDelete("protocols/{id:int}")]
    public async Task<IActionResult> DeleteProtocol(int id, CancellationToken ct) =>
        JsonRes(await tin.DeleteProtocolAsync(ResolveUserId(), id, ct));
}
