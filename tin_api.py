"""
TimeIsNow v2 API module — zero-dependency, backed by the 6 slim `tin_*` tables
inside `personal-postgres / timeisnow`.
"""
import json
import os
import secrets
import subprocess
from datetime import date

PG_CONTAINER = os.environ.get("PG_CONTAINER", "personal-postgres")
PG_HOST = os.environ.get("PG_HOST", "").strip()
PG_PORT = os.environ.get("PG_PORT", "5432").strip()
PG_USER = os.environ.get("PG_USER", "postgres")
PG_PASSWORD = os.environ.get("PG_PASSWORD", "")
PG_DB = os.environ.get("TIN_DB", "timeisnow")


def q(val) -> str:
    if val is None or val == "":
        return "NULL"
    s = str(val)
    while True:
        tag = "t_" + secrets.token_hex(5)
        if f"${tag}$" not in s:
            return f"${tag}${s}${tag}$"


def psql(sql: str, json_out: bool = False):
    env = None
    if PG_HOST:
        cmd = [
            "psql", "-h", PG_HOST, "-p", PG_PORT,
            "-U", PG_USER, "-d", PG_DB,
            "-v", "ON_ERROR_STOP=1",
        ]
        env = os.environ.copy()
        if PG_PASSWORD:
            env["PGPASSWORD"] = PG_PASSWORD
    else:
        cmd = [
            "docker", "exec", "-i", PG_CONTAINER,
            "psql", "-U", PG_USER, "-d", PG_DB,
            "-v", "ON_ERROR_STOP=1",
        ]
    if json_out:
        cmd += ["-t", "-A"]
    proc = subprocess.run(cmd, input=sql, text=True, capture_output=True, timeout=10, env=env)
    if proc.returncode != 0:
        raise RuntimeError(proc.stderr.strip() or "psql error")
    raw = proc.stdout.strip()
    return json.loads(raw) if (json_out and raw) else ([] if json_out else raw)


def get_overview(user_id: int):
    today = date.today().isoformat()
    uid = int(user_id)
    sql = f"""
    SELECT json_build_object(
      'today', '{today}',
      'todos', COALESCE((
        SELECT json_agg(t ORDER BY t.is_done ASC, t.due_date ASC NULLS LAST, t.id DESC)
        FROM (SELECT id, category, title, priority, due_date::text, is_done FROM tin_todos WHERE user_id={uid}) t
      ), '[]'::json),
      'habits', COALESCE((
        SELECT json_agg(h ORDER BY h.id ASC)
        FROM (
          SELECT hb.id, hb.category, hb.title,
                 EXISTS(SELECT 1 FROM tin_habit_logs hl WHERE hl.habit_id=hb.id AND hl.log_date='{today}' AND hl.done) AS done_today,
                 (SELECT count(*) FROM tin_habit_logs hl WHERE hl.habit_id=hb.id AND hl.done) AS total_logs
          FROM tin_habits hb WHERE hb.user_id={uid} AND hb.is_active
        ) h
      ), '[]'::json),
      'goals', COALESCE((
        SELECT json_agg(g ORDER BY g.id ASC)
        FROM (SELECT id, category, title, progress_pct, target_date::text FROM tin_goals WHERE user_id={uid}) g
      ), '[]'::json),
      'finance', COALESCE((
        SELECT json_agg(f ORDER BY f.entry_date DESC, f.id DESC)
        FROM (SELECT id, category, kind, amount::float8, label, entry_date::text FROM tin_finance WHERE user_id={uid} LIMIT 80) f
      ), '[]'::json),
      'journal', COALESCE((
        SELECT json_agg(j ORDER BY j.entry_date DESC, j.id DESC)
        FROM (SELECT id, entry_date::text, title, content, mood, energy, duration_min FROM tin_journal WHERE user_id={uid} LIMIT 40) j
      ), '[]'::json)
    );
    """
    return psql(sql, json_out=True)


def handle_tin_request(method: str, path: str, body: dict, user_id: int = 1):
    """Returns (status_code, json_payload) or None if path not handled."""
    uid = int(user_id)
    if method == "GET" and path == "/api/tin/overview":
        return 200, get_overview(uid)

    # Todos
    if method == "POST" and path == "/api/tin/todos":
        title = (body.get("title") or "").strip()
        if not title:
            return 400, {"error": "Title required"}
        cat = body.get("category") or "Personal"
        prio = body.get("priority") or "Medium"
        due = q(body.get("due_date")) if body.get("due_date") else "NULL"
        row = psql(
            f"INSERT INTO tin_todos (user_id, category, title, priority, due_date) "
            f"VALUES ({uid}, {q(cat)}, {q(title)}, {q(prio)}, {due}) "
            f"RETURNING row_to_json(tin_todos);",
            json_out=True,
        )
        return 201, row

    if method == "PATCH" and path.startswith("/api/tin/todos/"):
        tid = int(path.rsplit("/", 1)[-1])
        is_done = "true" if body.get("is_done") else "false"
        psql(f"UPDATE tin_todos SET is_done={is_done} WHERE id={tid} AND user_id={uid};")
        return 200, {"ok": True}

    if method == "DELETE" and path.startswith("/api/tin/todos/"):
        tid = int(path.rsplit("/", 1)[-1])
        psql(f"DELETE FROM tin_todos WHERE id={tid} AND user_id={uid};")
        return 200, {"ok": True}

    # Habits
    if method == "POST" and path == "/api/tin/habits":
        title = (body.get("title") or "").strip()
        if not title:
            return 400, {"error": "Title required"}
        cat = body.get("category") or "Personal"
        row = psql(
            f"INSERT INTO tin_habits (user_id, category, title) VALUES ({uid}, {q(cat)}, {q(title)}) "
            f"RETURNING row_to_json(tin_habits);",
            json_out=True,
        )
        return 201, row

    if method == "POST" and path.startswith("/api/tin/habits/") and path.endswith("/toggle"):
        hid = int(path.split("/")[4])
        today = date.today().isoformat()
        done = "true" if body.get("done") else "false"
        psql(
            f"INSERT INTO tin_habit_logs (habit_id, log_date, done) VALUES ({hid}, '{today}', {done}) "
            f"ON CONFLICT (habit_id, log_date) DO UPDATE SET done={done};"
        )
        return 200, {"ok": True}

    if method == "DELETE" and path.startswith("/api/tin/habits/"):
        hid = int(path.rsplit("/", 1)[-1])
        psql(f"DELETE FROM tin_habits WHERE id={hid} AND user_id={uid};")
        return 200, {"ok": True}

    # Goals
    if method == "POST" and path == "/api/tin/goals":
        title = (body.get("title") or "").strip()
        if not title:
            return 400, {"error": "Title required"}
        cat = body.get("category") or "Personal"
        pct = max(0, min(100, int(body.get("progress_pct", 0))))
        row = psql(
            f"INSERT INTO tin_goals (user_id, category, title, progress_pct) "
            f"VALUES ({uid}, {q(cat)}, {q(title)}, {pct}) RETURNING row_to_json(tin_goals);",
            json_out=True,
        )
        return 201, row

    if method == "PATCH" and path.startswith("/api/tin/goals/"):
        gid = int(path.rsplit("/", 1)[-1])
        pct = max(0, min(100, int(body.get("progress_pct", 0))))
        psql(f"UPDATE tin_goals SET progress_pct={pct} WHERE id={gid} AND user_id={uid};")
        return 200, {"ok": True}

    if method == "DELETE" and path.startswith("/api/tin/goals/"):
        gid = int(path.rsplit("/", 1)[-1])
        psql(f"DELETE FROM tin_goals WHERE id={gid} AND user_id={uid};")
        return 200, {"ok": True}

    # Finance
    if method == "POST" and path == "/api/tin/finance":
        amount = float(body.get("amount") or 0)
        if amount <= 0:
            return 400, {"error": "Amount must be > 0"}
        kind = "income" if body.get("kind") == "income" else "expense"
        cat = body.get("category") or "Personal"
        label = body.get("label") or ""
        edate = body.get("entry_date") or date.today().isoformat()
        row = psql(
            f"INSERT INTO tin_finance (user_id, category, kind, amount, label, entry_date) "
            f"VALUES ({uid}, {q(cat)}, {q(kind)}, {amount}, {q(label)}, {q(edate)}::date) "
            f"RETURNING row_to_json(tin_finance);",
            json_out=True,
        )
        return 201, row

    if method == "DELETE" and path.startswith("/api/tin/finance/"):
        fid = int(path.rsplit("/", 1)[-1])
        psql(f"DELETE FROM tin_finance WHERE id={fid} AND user_id={uid};")
        return 200, {"ok": True}

    # Journal
    if method == "POST" and path == "/api/tin/journal":
        content = (body.get("content") or "").strip()
        if not content:
            return 400, {"error": "Content required"}
        title = body.get("title") or "Daily Entry"
        edate = body.get("entry_date") or date.today().isoformat()
        mood = int(body["mood"]) if body.get("mood") else "NULL"
        energy = int(body["energy"]) if body.get("energy") else "NULL"
        row = psql(
            f"INSERT INTO tin_journal (user_id, entry_date, title, content, mood, energy) "
            f"VALUES ({uid}, {q(edate)}::date, {q(title)}, {q(content)}, {mood}, {energy}) "
            f"RETURNING row_to_json(tin_journal);",
            json_out=True,
        )
        return 201, row

    if method == "DELETE" and path.startswith("/api/tin/journal/"):
        jid = int(path.rsplit("/", 1)[-1])
        psql(f"DELETE FROM tin_journal WHERE id={jid} AND user_id={uid};")
        return 200, {"ok": True}

    return None
