using Npgsql;
using TimeIsNow.Application.Interfaces.Repositories;

namespace TimeIsNow.Infrastructure.Repositories;

public sealed class LifeOsRepository(string theSystemConnectionString) : ILifeOsRepository
{
    private volatile bool _initialized;

    private async Task EnsureSchemaAsync(NpgsqlConnection conn, CancellationToken ct)
    {
        if (_initialized) return;
        const string ddl = """
        CREATE TABLE IF NOT EXISTS lifeos_checkins (
          id TEXT PRIMARY KEY,
          date TEXT NOT NULL,
          month_key TEXT NOT NULL,
          scores JSONB NOT NULL,
          win TEXT NOT NULL DEFAULT '',
          blocker TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS lifeos_goals (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          area_id TEXT NOT NULL,
          quarter TEXT NOT NULL,
          progress INT NOT NULL DEFAULT 0,
          completed BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS lifeos_swot (
          quarter TEXT PRIMARY KEY,
          strengths JSONB NOT NULL DEFAULT '[]'::jsonb,
          weaknesses JSONB NOT NULL DEFAULT '[]'::jsonb,
          opportunities JSONB NOT NULL DEFAULT '[]'::jsonb,
          threats JSONB NOT NULL DEFAULT '[]'::jsonb,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS lifeos_reflections (
          month_key TEXT PRIMARY KEY,
          top_win TEXT NOT NULL DEFAULT '',
          key_lesson TEXT NOT NULL DEFAULT '',
          next_focus TEXT NOT NULL DEFAULT '',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """;
        await using var cmd = new NpgsqlCommand(ddl, conn);
        await cmd.ExecuteNonQueryAsync(ct);
        _initialized = true;
    }

    public async Task<string> GetStateJsonAsync(CancellationToken ct = default)
    {
        await using var conn = new NpgsqlConnection(theSystemConnectionString);
        await conn.OpenAsync(ct);
        await EnsureSchemaAsync(conn, ct);
        const string sql = """
        SELECT json_build_object(
          'checkins', COALESCE((
            SELECT json_agg(row_to_json(c)) FROM (
              SELECT id, date, month_key AS "monthKey", scores, win, blocker
              FROM lifeos_checkins ORDER BY date ASC, created_at ASC
            ) c
          ), '[]'::json),
          'goals', COALESCE((
            SELECT json_agg(row_to_json(g)) FROM (
              SELECT id, title, area_id AS "areaId", quarter, progress, completed
              FROM lifeos_goals ORDER BY completed ASC, created_at DESC
            ) g
          ), '[]'::json),
          'swot', COALESCE((
            SELECT json_object_agg(quarter, json_build_object(
              'quarter', quarter, 'strengths', strengths, 'weaknesses', weaknesses,
              'opportunities', opportunities, 'threats', threats
            )) FROM lifeos_swot
          ), '{}'::json),
          'reflections', COALESCE((
            SELECT json_object_agg(month_key, json_build_object(
              'monthKey', month_key, 'topWin', top_win, 'keyLesson', key_lesson, 'nextFocus', next_focus
            )) FROM lifeos_reflections
          ), '{}'::json)
        )::text;
        """;
        await using var cmd = new NpgsqlCommand(sql, conn);
        return (await cmd.ExecuteScalarAsync(ct))?.ToString() ?? "{}";
    }

    public async Task UpsertCheckinAsync(string id, string date, string monthKey, string scoresJson, string win, string blocker, CancellationToken ct = default)
    {
        await using var conn = new NpgsqlConnection(theSystemConnectionString);
        await conn.OpenAsync(ct);
        await EnsureSchemaAsync(conn, ct);
        await using var cmd = new NpgsqlCommand("""
            INSERT INTO lifeos_checkins (id, date, month_key, scores, win, blocker)
            VALUES (@id, @date, @mk, @scores::jsonb, @win, @blocker)
            ON CONFLICT (id) DO UPDATE SET
              date = EXCLUDED.date, month_key = EXCLUDED.month_key,
              scores = EXCLUDED.scores, win = EXCLUDED.win, blocker = EXCLUDED.blocker;
            """, conn);
        cmd.Parameters.AddWithValue("id", id);
        cmd.Parameters.AddWithValue("date", date);
        cmd.Parameters.AddWithValue("mk", monthKey);
        cmd.Parameters.AddWithValue("scores", scoresJson);
        cmd.Parameters.AddWithValue("win", win);
        cmd.Parameters.AddWithValue("blocker", blocker);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    public async Task UpsertGoalAsync(string id, string title, string areaId, string quarter, int progress, bool completed, CancellationToken ct = default)
    {
        await using var conn = new NpgsqlConnection(theSystemConnectionString);
        await conn.OpenAsync(ct);
        await EnsureSchemaAsync(conn, ct);
        await using var cmd = new NpgsqlCommand("""
            INSERT INTO lifeos_goals (id, title, area_id, quarter, progress, completed)
            VALUES (@id, @title, @area, @q, @prog, @comp)
            ON CONFLICT (id) DO UPDATE SET
              title = EXCLUDED.title, area_id = EXCLUDED.area_id, quarter = EXCLUDED.quarter,
              progress = EXCLUDED.progress, completed = EXCLUDED.completed;
            """, conn);
        cmd.Parameters.AddWithValue("id", id);
        cmd.Parameters.AddWithValue("title", title);
        cmd.Parameters.AddWithValue("area", areaId);
        cmd.Parameters.AddWithValue("q", quarter);
        cmd.Parameters.AddWithValue("prog", progress);
        cmd.Parameters.AddWithValue("comp", completed);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    public async Task DeleteGoalAsync(string id, CancellationToken ct = default)
    {
        await using var conn = new NpgsqlConnection(theSystemConnectionString);
        await conn.OpenAsync(ct);
        await EnsureSchemaAsync(conn, ct);
        await using var cmd = new NpgsqlCommand("DELETE FROM lifeos_goals WHERE id = @id;", conn);
        cmd.Parameters.AddWithValue("id", id);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    public async Task UpsertSwotAsync(string quarter, string strengthsJson, string weaknessesJson, string opportunitiesJson, string threatsJson, CancellationToken ct = default)
    {
        await using var conn = new NpgsqlConnection(theSystemConnectionString);
        await conn.OpenAsync(ct);
        await EnsureSchemaAsync(conn, ct);
        await using var cmd = new NpgsqlCommand("""
            INSERT INTO lifeos_swot (quarter, strengths, weaknesses, opportunities, threats, updated_at)
            VALUES (@q, @s::jsonb, @w::jsonb, @o::jsonb, @t::jsonb, NOW())
            ON CONFLICT (quarter) DO UPDATE SET
              strengths = EXCLUDED.strengths, weaknesses = EXCLUDED.weaknesses,
              opportunities = EXCLUDED.opportunities, threats = EXCLUDED.threats, updated_at = NOW();
            """, conn);
        cmd.Parameters.AddWithValue("q", quarter);
        cmd.Parameters.AddWithValue("s", strengthsJson);
        cmd.Parameters.AddWithValue("w", weaknessesJson);
        cmd.Parameters.AddWithValue("o", opportunitiesJson);
        cmd.Parameters.AddWithValue("t", threatsJson);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    public async Task UpsertReflectionAsync(string monthKey, string topWin, string keyLesson, string nextFocus, CancellationToken ct = default)
    {
        await using var conn = new NpgsqlConnection(theSystemConnectionString);
        await conn.OpenAsync(ct);
        await EnsureSchemaAsync(conn, ct);
        await using var cmd = new NpgsqlCommand("""
            INSERT INTO lifeos_reflections (month_key, top_win, key_lesson, next_focus, updated_at)
            VALUES (@mk, @win, @lesson, @focus, NOW())
            ON CONFLICT (month_key) DO UPDATE SET
              top_win = EXCLUDED.top_win, key_lesson = EXCLUDED.key_lesson,
              next_focus = EXCLUDED.next_focus, updated_at = NOW();
            """, conn);
        cmd.Parameters.AddWithValue("mk", monthKey);
        cmd.Parameters.AddWithValue("win", topWin);
        cmd.Parameters.AddWithValue("lesson", keyLesson);
        cmd.Parameters.AddWithValue("focus", nextFocus);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    public async Task ResetAllAsync(CancellationToken ct = default)
    {
        await using var conn = new NpgsqlConnection(theSystemConnectionString);
        await conn.OpenAsync(ct);
        await EnsureSchemaAsync(conn, ct);
        await using var cmd = new NpgsqlCommand("DELETE FROM lifeos_checkins; DELETE FROM lifeos_goals; DELETE FROM lifeos_swot; DELETE FROM lifeos_reflections;", conn);
        await cmd.ExecuteNonQueryAsync(ct);
    }
}

public sealed class HubNotesRepository(string theSystemConnectionString) : IHubNotesRepository
{
    public async Task<string> GetAllNotesJsonAsync(CancellationToken ct = default)
    {
        await using var conn = new NpgsqlConnection(theSystemConnectionString);
        await conn.OpenAsync(ct);
        const string sql = """
        SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json)::text
        FROM (
          SELECT id, title, folder,
                 content_md AS content,
                 content_html AS html,
                 tags,
                 to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS "updatedAt"
          FROM notes
          ORDER BY updated_at DESC
        ) t;
        """;
        await using var cmd = new NpgsqlCommand(sql, conn);
        return (await cmd.ExecuteScalarAsync(ct))?.ToString() ?? "[]";
    }

    public async Task UpsertNoteAsync(string id, string title, string folder, string contentMd, string contentHtml, string tagsJson, CancellationToken ct = default)
    {
        await using var conn = new NpgsqlConnection(theSystemConnectionString);
        await conn.OpenAsync(ct);
        await using var cmd = new NpgsqlCommand("""
            INSERT INTO notes (id, title, folder, content_md, content_html, tags, updated_at)
            VALUES (@id, @title, @folder, @md, @html, @tags::jsonb, NOW())
            ON CONFLICT (id) DO UPDATE SET
              title = EXCLUDED.title, folder = EXCLUDED.folder,
              content_md = EXCLUDED.content_md, content_html = EXCLUDED.content_html,
              tags = EXCLUDED.tags, updated_at = NOW();
            """, conn);
        cmd.Parameters.AddWithValue("id", id);
        cmd.Parameters.AddWithValue("title", title);
        cmd.Parameters.AddWithValue("folder", folder);
        cmd.Parameters.AddWithValue("md", contentMd);
        cmd.Parameters.AddWithValue("html", contentHtml);
        cmd.Parameters.AddWithValue("tags", tagsJson);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    public async Task DeleteNoteAsync(string id, CancellationToken ct = default)
    {
        await using var conn = new NpgsqlConnection(theSystemConnectionString);
        await conn.OpenAsync(ct);
        await using var cmd = new NpgsqlCommand("DELETE FROM notes WHERE id = @id;", conn);
        cmd.Parameters.AddWithValue("id", id);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    public async Task InsertImageRecordAsync(string id, string? noteId, string fileName, string storedName, string urlPath, string mimeType, int sizeBytes, CancellationToken ct = default)
    {
        await using var conn = new NpgsqlConnection(theSystemConnectionString);
        await conn.OpenAsync(ct);
        await using var cmd = new NpgsqlCommand("""
            INSERT INTO note_images (id, note_id, file_name, stored_name, url_path, mime_type, size_bytes)
            VALUES (@id, @nid, @fname, @sname, @url, @mime, @size);
            """, conn);
        cmd.Parameters.AddWithValue("id", id);
        cmd.Parameters.AddWithValue("nid", (object?)noteId ?? DBNull.Value);
        cmd.Parameters.AddWithValue("fname", fileName);
        cmd.Parameters.AddWithValue("sname", storedName);
        cmd.Parameters.AddWithValue("url", urlPath);
        cmd.Parameters.AddWithValue("mime", mimeType);
        cmd.Parameters.AddWithValue("size", sizeBytes);
        await cmd.ExecuteNonQueryAsync(ct);
    }
}
