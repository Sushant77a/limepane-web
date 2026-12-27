using Npgsql;
using NpgsqlTypes;
using TimeIsNow.Application.Interfaces.Repositories;

namespace TimeIsNow.Infrastructure.Repositories;

public sealed class TinWorkspaceRepository(string connectionString) : ITinWorkspaceRepository
{
    private const string ScheduleSubquery = """
      COALESCE((
        SELECT json_agg(s ORDER BY s.sort_key ASC, s.end_time ASC, s.id ASC)
        FROM (
          SELECT sc.id,
                 sc.title,
                 sc.category,
                 to_char(sc.start_time, 'HH24:MI') AS start_time,
                 to_char(sc.end_time, 'HH24:MI') AS end_time,
                 sc.recurrence,
                 sc.days_of_week,
                 sc.specific_date::text AS specific_date,
                 sc.notes,
                 COALESCE(sl.status, 'planned') AS status,
                 CASE WHEN EXTRACT(HOUR FROM sc.start_time) < 5
                      THEN (sc.start_time::interval + INTERVAL '24 hours')
                      ELSE sc.start_time::interval
                 END AS sort_key
          FROM tin_schedule sc
          LEFT JOIN tin_schedule_logs sl
            ON sl.schedule_id = sc.id AND sl.log_date = @target_date::date
          WHERE sc.user_id = @uid
            AND sc.is_active
            AND sc.archived_at IS NULL
            AND COALESCE(sl.status, 'planned') <> 'override'
            AND (
              (sc.recurrence = 'once' AND sc.specific_date = @target_date::date)
              OR (sc.recurrence <> 'once' AND EXTRACT(ISODOW FROM @target_date::date)::smallint = ANY(sc.days_of_week))
            )
        ) s
      ), '[]'::json)
      """;

    private async Task<string> ScalarJsonAsync(string sql, Action<NpgsqlCommand> bind, CancellationToken ct)
    {
        await using var conn = new NpgsqlConnection(connectionString);
        await conn.OpenAsync(ct);
        await using var cmd = new NpgsqlCommand(sql, conn);
        bind(cmd);
        var res = await cmd.ExecuteScalarAsync(ct);
        return res?.ToString() ?? "{}";
    }

    private async Task ExecAsync(string sql, Action<NpgsqlCommand> bind, CancellationToken ct)
    {
        await using var conn = new NpgsqlConnection(connectionString);
        await conn.OpenAsync(ct);
        await using var cmd = new NpgsqlCommand(sql, conn);
        bind(cmd);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    public Task<string> GetOverviewJsonAsync(int userId, string todayIso, string scheduleDateIso, CancellationToken ct = default)
    {
        var todaySub = ScheduleSubquery.Replace("@target_date", "@today");
        var schedSub = ScheduleSubquery.Replace("@target_date", "@sched_date");

        var sql = $"""
        SELECT json_build_object(
          'today', @today::text,
          'schedule_date', @sched_date::text,
          'schedule_date_customized', (
            EXISTS(
              SELECT 1 FROM tin_schedule sc
              WHERE sc.user_id = @uid AND sc.is_active AND sc.archived_at IS NULL
                AND sc.recurrence = 'once' AND sc.specific_date = @sched_date::date
            )
            OR EXISTS(
              SELECT 1 FROM tin_schedule_logs sl
              JOIN tin_schedule sc ON sc.id = sl.schedule_id
              WHERE sc.user_id = @uid AND sl.log_date = @sched_date::date AND sl.status IN ('override', 'skipped')
            )
          ),
          'schedule', {todaySub},
          'schedule_for_date', {schedSub},
          'routines', COALESCE((
            SELECT json_agg(r ORDER BY r.sort_key ASC, r.end_time ASC, r.id ASC)
            FROM (
              SELECT sc.id, sc.title, sc.category,
                     to_char(sc.start_time, 'HH24:MI') AS start_time,
                     to_char(sc.end_time, 'HH24:MI') AS end_time,
                     sc.recurrence, sc.days_of_week, sc.notes,
                     CASE WHEN EXTRACT(HOUR FROM sc.start_time) < 5
                          THEN (sc.start_time::interval + INTERVAL '24 hours')
                          ELSE sc.start_time::interval
                     END AS sort_key
              FROM tin_schedule sc
              WHERE sc.user_id = @uid AND sc.is_active AND sc.archived_at IS NULL AND sc.recurrence <> 'once'
            ) r
          ), '[]'::json),
          'todos', COALESCE((
            SELECT json_agg(t ORDER BY t.is_done ASC, t.due_date ASC NULLS LAST, t.id DESC)
            FROM (SELECT id, category, title, priority, due_date::text, is_done, notes, goal_id
                  FROM tin_todos WHERE user_id = @uid AND archived_at IS NULL) t
          ), '[]'::json),
          'habits', COALESCE((
            SELECT json_agg(h ORDER BY h.id ASC)
            FROM (
              SELECT hb.id, hb.category, hb.title, hb.target_per_week,
                     EXISTS(SELECT 1 FROM tin_habit_logs hl WHERE hl.habit_id = hb.id AND hl.log_date = @today::date AND hl.done) AS done_today,
                     (SELECT count(*) FROM tin_habit_logs hl WHERE hl.habit_id = hb.id AND hl.done) AS total_logs
              FROM tin_habits hb WHERE hb.user_id = @uid AND hb.is_active AND hb.archived_at IS NULL
            ) h
          ), '[]'::json),
          'goals', COALESCE((
            SELECT json_agg(g ORDER BY g.id ASC)
            FROM (SELECT id, category, title, progress_pct, target_date::text, status, notes
                  FROM tin_goals WHERE user_id = @uid AND archived_at IS NULL) g
          ), '[]'::json),
          'finance', COALESCE((
            SELECT json_agg(f ORDER BY f.entry_date DESC, f.id DESC)
            FROM (SELECT id, category, kind, amount::float8, label, entry_date::text, payment_method, notes
                  FROM tin_finance WHERE user_id = @uid AND archived_at IS NULL LIMIT 80) f
          ), '[]'::json),
          'journal', COALESCE((
            SELECT json_agg(j ORDER BY j.entry_date DESC, j.id DESC)
            FROM (SELECT id, entry_date::text, title, content, mood, energy, card_color, is_favorite, tags
                  FROM tin_journal WHERE user_id = @uid AND archived_at IS NULL LIMIT 60) j
          ), '[]'::json),
          'sparks', COALESCE((
            SELECT json_agg(sp ORDER BY sp.created_at DESC, sp.id DESC)
            FROM (
              SELECT id, insight, takeaway, source, source_url, lens, importance, tags,
                     recall_count, last_recalled_at::text AS last_recalled_at,
                     (archived_at IS NOT NULL) AS is_archived,
                     to_char(created_at, 'YYYY-MM-DD') AS created_date, created_at
              FROM tin_sparks WHERE user_id = @uid
            ) sp
          ), '[]'::json),
          'yes_logs', COALESCE((
            SELECT json_agg(y ORDER BY y.entry_date DESC, y.id DESC)
            FROM (
              SELECT id, what, category, feeling, entry_date::text AS entry_date, created_at
              FROM tin_yes_logs WHERE user_id = @uid AND archived_at IS NULL
              ORDER BY entry_date DESC, id DESC LIMIT 60
            ) y
          ), '[]'::json),
          'protocols', COALESCE((
            SELECT json_agg(p ORDER BY CASE p.status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 WHEN 'completed' THEN 2 ELSE 3 END, p.id DESC)
            FROM (
              SELECT pr.id, pr.title, pr.source, pr.source_url, pr.duration_days,
                     pr.start_date::text AS start_date, pr.accent, pr.steps, pr.status, pr.spark_id,
                     COALESCE((
                       SELECT json_agg(pl.step_id)
                       FROM tin_protocol_logs pl
                       WHERE pl.protocol_id = pr.id AND pl.log_date = @today::date
                     ), '[]'::json) AS done_today_steps,
                     (SELECT COUNT(DISTINCT pl.log_date)::int FROM tin_protocol_logs pl WHERE pl.protocol_id = pr.id) AS active_days
              FROM tin_protocols pr
              WHERE pr.user_id = @uid AND pr.archived_at IS NULL
            ) p
          ), '[]'::json)
        )::text;
        """;

        return ScalarJsonAsync(sql, cmd =>
        {
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("today", todayIso);
            cmd.Parameters.AddWithValue("sched_date", scheduleDateIso);
        }, ct);
    }

    public Task<string> GetScheduleForDateJsonAsync(int userId, string targetDateIso, CancellationToken ct = default)
    {
        var sql = $"SELECT json_build_object('date', @target_date::text, 'items', {ScheduleSubquery})::text;";
        return ScalarJsonAsync(sql, cmd =>
        {
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("target_date", targetDateIso);
        }, ct);
    }

    public Task<string> CreateScheduleAsync(int userId, string title, string category, string startTime, string endTime, string recurrence, short[]? daysOfWeek, string? specificDate, string notes, CancellationToken ct = default)
    {
        const string sql = """
        INSERT INTO tin_schedule (user_id, title, category, start_time, end_time, recurrence, days_of_week, specific_date, notes)
        VALUES (@uid, @title, @cat, @start::time, @end::time, @rec, @days, @spec::date, @notes)
        RETURNING json_build_object(
          'id', id, 'title', title, 'category', category,
          'start_time', to_char(start_time, 'HH24:MI'), 'end_time', to_char(end_time, 'HH24:MI'),
          'recurrence', recurrence, 'days_of_week', days_of_week,
          'specific_date', specific_date::text, 'notes', notes
        )::text;
        """;
        return ScalarJsonAsync(sql, cmd =>
        {
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("title", title);
            cmd.Parameters.AddWithValue("cat", category);
            cmd.Parameters.AddWithValue("start", startTime);
            cmd.Parameters.AddWithValue("end", endTime);
            cmd.Parameters.AddWithValue("rec", recurrence);
            cmd.Parameters.Add("days", NpgsqlDbType.Array | NpgsqlDbType.Smallint).Value = (object?)daysOfWeek ?? DBNull.Value;
            cmd.Parameters.AddWithValue("spec", (object?)specificDate ?? DBNull.Value);
            cmd.Parameters.AddWithValue("notes", notes);
        }, ct);
    }

    public Task UpdateScheduleAsync(int userId, int id, string title, string category, string startTime, string endTime, string recurrence, short[]? daysOfWeek, string? specificDate, string notes, CancellationToken ct = default)
    {
        const string sql = """
        UPDATE tin_schedule
        SET title = @title, category = @cat, start_time = @start::time, end_time = @end::time,
            recurrence = @rec, days_of_week = @days, specific_date = @spec::date, notes = @notes
        WHERE id = @id AND user_id = @uid;
        """;
        return ExecAsync(sql, cmd =>
        {
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("title", title);
            cmd.Parameters.AddWithValue("cat", category);
            cmd.Parameters.AddWithValue("start", startTime);
            cmd.Parameters.AddWithValue("end", endTime);
            cmd.Parameters.AddWithValue("rec", recurrence);
            cmd.Parameters.Add("days", NpgsqlDbType.Array | NpgsqlDbType.Smallint).Value = (object?)daysOfWeek ?? DBNull.Value;
            cmd.Parameters.AddWithValue("spec", (object?)specificDate ?? DBNull.Value);
            cmd.Parameters.AddWithValue("notes", notes);
        }, ct);
    }

    public async Task OverrideScheduleDayAsync(int userId, int id, string targetDate, string title, string category, string startTime, string endTime, string notes, CancellationToken ct = default)
    {
        await using var conn = new NpgsqlConnection(connectionString);
        await conn.OpenAsync(ct);
        await using var tx = await conn.BeginTransactionAsync(ct);

        await using (var cmd1 = new NpgsqlCommand("""
            INSERT INTO tin_schedule_logs (schedule_id, log_date, status)
            SELECT id, @target::date, 'override' FROM tin_schedule WHERE id = @id AND user_id = @uid
            ON CONFLICT (schedule_id, log_date) DO UPDATE SET status = 'override';
            """, conn, tx))
        {
            cmd1.Parameters.AddWithValue("id", id);
            cmd1.Parameters.AddWithValue("uid", userId);
            cmd1.Parameters.AddWithValue("target", targetDate);
            await cmd1.ExecuteNonQueryAsync(ct);
        }

        await using (var cmd2 = new NpgsqlCommand("""
            INSERT INTO tin_schedule (user_id, title, category, start_time, end_time, recurrence, days_of_week, specific_date, notes)
            VALUES (@uid, @title, @cat, @start::time, @end::time, 'once', NULL, @target::date, @notes);
            """, conn, tx))
        {
            cmd2.Parameters.AddWithValue("uid", userId);
            cmd2.Parameters.AddWithValue("title", title);
            cmd2.Parameters.AddWithValue("cat", category);
            cmd2.Parameters.AddWithValue("start", startTime);
            cmd2.Parameters.AddWithValue("end", endTime);
            cmd2.Parameters.AddWithValue("target", targetDate);
            cmd2.Parameters.AddWithValue("notes", notes);
            await cmd2.ExecuteNonQueryAsync(ct);
        }

        await tx.CommitAsync(ct);
    }

    public async Task ResetScheduleDayAsync(int userId, string targetDate, CancellationToken ct = default)
    {
        await using var conn = new NpgsqlConnection(connectionString);
        await conn.OpenAsync(ct);
        await using var tx = await conn.BeginTransactionAsync(ct);

        await using (var c1 = new NpgsqlCommand("DELETE FROM tin_schedule WHERE user_id = @uid AND recurrence = 'once' AND specific_date = @target::date;", conn, tx))
        {
            c1.Parameters.AddWithValue("uid", userId);
            c1.Parameters.AddWithValue("target", targetDate);
            await c1.ExecuteNonQueryAsync(ct);
        }
        await using (var c2 = new NpgsqlCommand("""
            DELETE FROM tin_schedule_logs sl USING tin_schedule sc
            WHERE sl.schedule_id = sc.id AND sc.user_id = @uid AND sl.log_date = @target::date
              AND sl.status IN ('override', 'skipped');
            """, conn, tx))
        {
            c2.Parameters.AddWithValue("uid", userId);
            c2.Parameters.AddWithValue("target", targetDate);
            await c2.ExecuteNonQueryAsync(ct);
        }

        await tx.CommitAsync(ct);
    }

    public Task SetScheduleStatusAsync(int userId, int id, string logDate, string status, CancellationToken ct = default)
    {
        if (status == "planned")
        {
            return ExecAsync("""
                DELETE FROM tin_schedule_logs sl USING tin_schedule sc
                WHERE sl.schedule_id = sc.id AND sc.id = @id AND sc.user_id = @uid AND sl.log_date = @d::date;
                """, cmd =>
            {
                cmd.Parameters.AddWithValue("id", id);
                cmd.Parameters.AddWithValue("uid", userId);
                cmd.Parameters.AddWithValue("d", logDate);
            }, ct);
        }
        return ExecAsync("""
            INSERT INTO tin_schedule_logs (schedule_id, log_date, status)
            SELECT id, @d::date, @status FROM tin_schedule WHERE id = @id AND user_id = @uid
            ON CONFLICT (schedule_id, log_date) DO UPDATE SET status = EXCLUDED.status;
            """, cmd =>
        {
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("d", logDate);
            cmd.Parameters.AddWithValue("status", status);
        }, ct);
    }

    public Task DeleteScheduleAsync(int userId, int id, CancellationToken ct = default) =>
        ExecAsync("DELETE FROM tin_schedule WHERE id = @id AND user_id = @uid;", cmd =>
        {
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
        }, ct);

    public Task<string> CreateTodoAsync(int userId, string category, string title, string priority, string? dueDate, CancellationToken ct = default) =>
        ScalarJsonAsync("""
            INSERT INTO tin_todos (user_id, category, title, priority, due_date)
            VALUES (@uid, @cat, @title, @prio, @due::date)
            RETURNING row_to_json(tin_todos)::text;
            """, cmd =>
        {
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("cat", category);
            cmd.Parameters.AddWithValue("title", title);
            cmd.Parameters.AddWithValue("prio", priority);
            cmd.Parameters.AddWithValue("due", (object?)dueDate ?? DBNull.Value);
        }, ct);

    public Task SetTodoDoneAsync(int userId, int id, bool isDone, CancellationToken ct = default) =>
        ExecAsync("UPDATE tin_todos SET is_done = @done, completed_at = CASE WHEN @done THEN NOW() ELSE NULL END WHERE id = @id AND user_id = @uid;", cmd =>
        {
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("done", isDone);
        }, ct);

    public Task DeleteTodoAsync(int userId, int id, CancellationToken ct = default) =>
        ExecAsync("DELETE FROM tin_todos WHERE id = @id AND user_id = @uid;", cmd =>
        {
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
        }, ct);

    public Task<string> CreateHabitAsync(int userId, string category, string title, CancellationToken ct = default) =>
        ScalarJsonAsync("INSERT INTO tin_habits (user_id, category, title) VALUES (@uid, @cat, @title) RETURNING row_to_json(tin_habits)::text;", cmd =>
        {
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("cat", category);
            cmd.Parameters.AddWithValue("title", title);
        }, ct);

    public Task ToggleHabitAsync(int userId, int id, string logDate, bool done, CancellationToken ct = default) =>
        ExecAsync("""
            INSERT INTO tin_habit_logs (habit_id, log_date, done)
            SELECT id, @d::date, @done FROM tin_habits WHERE id = @id AND user_id = @uid
            ON CONFLICT (habit_id, log_date) DO UPDATE SET done = EXCLUDED.done;
            """, cmd =>
        {
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("d", logDate);
            cmd.Parameters.AddWithValue("done", done);
        }, ct);

    public Task DeleteHabitAsync(int userId, int id, CancellationToken ct = default) =>
        ExecAsync("DELETE FROM tin_habits WHERE id = @id AND user_id = @uid;", cmd =>
        {
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
        }, ct);

    public Task<string> CreateGoalAsync(int userId, string category, string title, int progressPct, CancellationToken ct = default) =>
        ScalarJsonAsync("INSERT INTO tin_goals (user_id, category, title, progress_pct) VALUES (@uid, @cat, @title, @pct) RETURNING row_to_json(tin_goals)::text;", cmd =>
        {
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("cat", category);
            cmd.Parameters.AddWithValue("title", title);
            cmd.Parameters.AddWithValue("pct", progressPct);
        }, ct);

    public Task UpdateGoalProgressAsync(int userId, int id, int progressPct, CancellationToken ct = default) =>
        ExecAsync("UPDATE tin_goals SET progress_pct = @pct WHERE id = @id AND user_id = @uid;", cmd =>
        {
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("pct", progressPct);
        }, ct);

    public Task DeleteGoalAsync(int userId, int id, CancellationToken ct = default) =>
        ExecAsync("DELETE FROM tin_goals WHERE id = @id AND user_id = @uid;", cmd =>
        {
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
        }, ct);

    public Task<string> CreateFinanceAsync(int userId, string category, string kind, decimal amount, string label, string entryDate, CancellationToken ct = default) =>
        ScalarJsonAsync("""
            INSERT INTO tin_finance (user_id, category, kind, amount, label, entry_date)
            VALUES (@uid, @cat, @kind, @amt, @label, @edate::date)
            RETURNING row_to_json(tin_finance)::text;
            """, cmd =>
        {
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("cat", category);
            cmd.Parameters.AddWithValue("kind", kind);
            cmd.Parameters.AddWithValue("amt", amount);
            cmd.Parameters.AddWithValue("label", label);
            cmd.Parameters.AddWithValue("edate", entryDate);
        }, ct);

    public Task DeleteFinanceAsync(int userId, int id, CancellationToken ct = default) =>
        ExecAsync("DELETE FROM tin_finance WHERE id = @id AND user_id = @uid;", cmd =>
        {
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
        }, ct);

    public Task<string> CreateJournalAsync(int userId, string entryDate, string title, string content, int? mood, int? energy, string cardColor, CancellationToken ct = default) =>
        ScalarJsonAsync("""
            INSERT INTO tin_journal (user_id, entry_date, title, content, mood, energy, card_color)
            VALUES (@uid, @edate::date, @title, @content, @mood, @energy, @color)
            RETURNING row_to_json(tin_journal)::text;
            """, cmd =>
        {
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("edate", entryDate);
            cmd.Parameters.AddWithValue("title", title);
            cmd.Parameters.AddWithValue("content", content);
            cmd.Parameters.AddWithValue("mood", (object?)mood ?? DBNull.Value);
            cmd.Parameters.AddWithValue("energy", (object?)energy ?? DBNull.Value);
            cmd.Parameters.AddWithValue("color", cardColor);
        }, ct);

    public Task UpdateJournalAsync(int userId, int id, string? title, string? content, string? entryDate, bool hasMood, int? mood, bool hasEnergy, int? energy, string? cardColor, bool? isFavorite, CancellationToken ct = default)
    {
        var sets = new List<string>();
        return ExecAsync("", cmd =>
        {
            if (title is not null) { sets.Add("title = @title"); cmd.Parameters.AddWithValue("title", title); }
            if (content is not null) { sets.Add("content = @content"); cmd.Parameters.AddWithValue("content", content); }
            if (entryDate is not null) { sets.Add("entry_date = @edate::date"); cmd.Parameters.AddWithValue("edate", entryDate); }
            if (hasMood) { sets.Add("mood = @mood"); cmd.Parameters.AddWithValue("mood", (object?)mood ?? DBNull.Value); }
            if (hasEnergy) { sets.Add("energy = @energy"); cmd.Parameters.AddWithValue("energy", (object?)energy ?? DBNull.Value); }
            if (cardColor is not null) { sets.Add("card_color = @color"); cmd.Parameters.AddWithValue("color", cardColor); }
            if (isFavorite.HasValue) { sets.Add("is_favorite = @fav"); cmd.Parameters.AddWithValue("fav", isFavorite.Value); }
            if (sets.Count == 0) { cmd.CommandText = "SELECT 1;"; return; }
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.CommandText = $"UPDATE tin_journal SET {string.Join(", ", sets)} WHERE id = @id AND user_id = @uid;";
        }, ct);
    }

    public Task DeleteJournalAsync(int userId, int id, CancellationToken ct = default) =>
        ExecAsync("DELETE FROM tin_journal WHERE id = @id AND user_id = @uid;", cmd =>
        {
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
        }, ct);

    public Task<string> CreateSparkAsync(int userId, string insight, string takeaway, string source, string sourceUrl, string lens, int importance, CancellationToken ct = default) =>
        ScalarJsonAsync("""
            INSERT INTO tin_sparks (user_id, insight, takeaway, source, source_url, lens, importance)
            VALUES (@uid, @insight, @takeaway, @source, @source_url, @lens, @imp)
            RETURNING json_build_object(
              'id', id, 'insight', insight, 'takeaway', takeaway, 'source', source, 'source_url', source_url,
              'lens', lens, 'importance', importance, 'recall_count', recall_count,
              'last_recalled_at', last_recalled_at::text, 'created_date', to_char(created_at, 'YYYY-MM-DD')
            )::text;
            """, cmd =>
        {
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("insight", insight);
            cmd.Parameters.AddWithValue("takeaway", takeaway);
            cmd.Parameters.AddWithValue("source", source);
            cmd.Parameters.AddWithValue("source_url", sourceUrl);
            cmd.Parameters.AddWithValue("lens", lens);
            cmd.Parameters.AddWithValue("imp", importance);
        }, ct);

    public Task UpdateSparkAsync(int userId, int id, int? importance, bool recalled, string? recallDate, string? insight, string? takeaway, string? source, string? sourceUrl, string? lens, bool? archived, CancellationToken ct = default)
    {
        var sets = new List<string>();
        return ExecAsync("", cmd =>
        {
            if (importance.HasValue) { sets.Add("importance = @imp"); cmd.Parameters.AddWithValue("imp", importance.Value); }
            if (recalled && recallDate is not null)
            {
                sets.Add("recall_count = recall_count + 1");
                sets.Add("last_recalled_at = @rdate::date");
                cmd.Parameters.AddWithValue("rdate", recallDate);
            }
            if (insight is not null) { sets.Add("insight = @insight"); cmd.Parameters.AddWithValue("insight", insight); }
            if (takeaway is not null) { sets.Add("takeaway = @takeaway"); cmd.Parameters.AddWithValue("takeaway", takeaway); }
            if (source is not null) { sets.Add("source = @source"); cmd.Parameters.AddWithValue("source", source); }
            if (sourceUrl is not null) { sets.Add("source_url = @surl"); cmd.Parameters.AddWithValue("surl", sourceUrl); }
            if (lens is not null) { sets.Add("lens = @lens"); cmd.Parameters.AddWithValue("lens", lens); }
            if (archived.HasValue) { sets.Add(archived.Value ? "archived_at = NOW()" : "archived_at = NULL"); }
            if (sets.Count == 0) { cmd.CommandText = "SELECT 1;"; return; }
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.CommandText = $"UPDATE tin_sparks SET {string.Join(", ", sets)} WHERE id = @id AND user_id = @uid;";
        }, ct);
    }

    public Task DeleteSparkAsync(int userId, int id, CancellationToken ct = default) =>
        ExecAsync("DELETE FROM tin_sparks WHERE id = @id AND user_id = @uid;", cmd =>
        {
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
        }, ct);

    public Task<string> CreateYesLogAsync(int userId, string what, string category, string feeling, string entryDate, CancellationToken ct = default) =>
        ScalarJsonAsync("""
            INSERT INTO tin_yes_logs (user_id, what, category, feeling, entry_date)
            VALUES (@uid, @what, @cat, @feeling, @edate::date)
            RETURNING json_build_object(
              'id', id, 'what', what, 'category', category, 'feeling', feeling, 'entry_date', entry_date::text
            )::text;
            """, cmd =>
        {
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("what", what);
            cmd.Parameters.AddWithValue("cat", category);
            cmd.Parameters.AddWithValue("feeling", feeling);
            cmd.Parameters.AddWithValue("edate", entryDate);
        }, ct);

    public Task DeleteYesLogAsync(int userId, int id, CancellationToken ct = default) =>
        ExecAsync("DELETE FROM tin_yes_logs WHERE id = @id AND user_id = @uid;", cmd =>
        {
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
        }, ct);

    public Task<string> CreateProtocolAsync(int userId, string title, string source, string sourceUrl, int durationDays, string startDate, string accent, string stepsJson, int? sparkId, CancellationToken ct = default) =>
        ScalarJsonAsync("""
            INSERT INTO tin_protocols (user_id, title, source, source_url, duration_days, start_date, accent, steps, spark_id)
            VALUES (@uid, @title, @source, @surl, @dur, @sdate::date, @accent, @steps::jsonb, @spark_id)
            RETURNING json_build_object(
              'id', id, 'title', title, 'source', source, 'source_url', source_url,
              'duration_days', duration_days, 'start_date', start_date::text,
              'accent', accent, 'steps', steps, 'status', status, 'spark_id', spark_id,
              'done_today_steps', '[]'::json, 'active_days', 0
            )::text;
            """, cmd =>
        {
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("title", title);
            cmd.Parameters.AddWithValue("source", source);
            cmd.Parameters.AddWithValue("surl", sourceUrl);
            cmd.Parameters.AddWithValue("dur", (short)durationDays);
            cmd.Parameters.AddWithValue("sdate", startDate);
            cmd.Parameters.AddWithValue("accent", accent);
            cmd.Parameters.AddWithValue("steps", stepsJson);
            cmd.Parameters.AddWithValue("spark_id", (object?)sparkId ?? DBNull.Value);
        }, ct);

    public Task UpdateProtocolAsync(int userId, int id, string? title, string? source, string? sourceUrl, int? durationDays, string? accent, string? stepsJson, string? status, CancellationToken ct = default)
    {
        var sets = new List<string>();
        return ExecAsync("", cmd =>
        {
            if (title is not null) { sets.Add("title = @title"); cmd.Parameters.AddWithValue("title", title); }
            if (source is not null) { sets.Add("source = @source"); cmd.Parameters.AddWithValue("source", source); }
            if (sourceUrl is not null) { sets.Add("source_url = @surl"); cmd.Parameters.AddWithValue("surl", sourceUrl); }
            if (durationDays.HasValue) { sets.Add("duration_days = @dur"); cmd.Parameters.AddWithValue("dur", (short)durationDays.Value); }
            if (accent is not null) { sets.Add("accent = @accent"); cmd.Parameters.AddWithValue("accent", accent); }
            if (stepsJson is not null) { sets.Add("steps = @steps::jsonb"); cmd.Parameters.AddWithValue("steps", stepsJson); }
            if (status is not null)
            {
                sets.Add("status = @status");
                cmd.Parameters.AddWithValue("status", status);
            }
            if (sets.Count == 0) { cmd.CommandText = "SELECT 1;"; return; }
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.CommandText = $"UPDATE tin_protocols SET {string.Join(", ", sets)} WHERE id = @id AND user_id = @uid;";
        }, ct);
    }

    public Task ToggleProtocolStepAsync(int userId, int id, string logDate, string stepId, bool done, CancellationToken ct = default)
    {
        var sql = done
            ? """
              INSERT INTO tin_protocol_logs (protocol_id, user_id, log_date, step_id)
              SELECT id, user_id, @ldate::date, @step_id FROM tin_protocols WHERE id = @id AND user_id = @uid
              ON CONFLICT (protocol_id, log_date, step_id) DO NOTHING;
              """
            : "DELETE FROM tin_protocol_logs WHERE protocol_id = @id AND user_id = @uid AND log_date = @ldate::date AND step_id = @step_id;";
        return ExecAsync(sql, cmd =>
        {
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
            cmd.Parameters.AddWithValue("ldate", logDate);
            cmd.Parameters.AddWithValue("step_id", stepId);
        }, ct);
    }

    public Task DeleteProtocolAsync(int userId, int id, CancellationToken ct = default) =>
        ExecAsync("DELETE FROM tin_protocols WHERE id = @id AND user_id = @uid;", cmd =>
        {
            cmd.Parameters.AddWithValue("id", id);
            cmd.Parameters.AddWithValue("uid", userId);
        }, ct);
}
