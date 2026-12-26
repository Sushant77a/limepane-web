#!/usr/bin/env python3
"""
Unified zero-dependency server for LimePane Web Hub on port 8000:
- /                -> LimePane Web Hub
- /notes/          -> Standalone Obsidian-style Notes app (apps/notes/)
- /time-is-now/    -> TimeIsNow v2 Life OS app (apps/time-is-now-v2/)
- /uploads/        -> Image uploads from UPLOADS_DIR (default ./uploads)
- /api/status      -> Live hub status (RAM, Docker DBs, project online states)
- /api/notes*      -> Postgres-backed Notes API (DB: the_system in personal-postgres)
- /api/images      -> Image upload API (writes to uploads/ + note_images table)
- /api/tin/*       -> TimeIsNow v2 API (DB: timeisnow)
- /api/auth/*      -> Single Sign-On proxy to TimeIsNow .NET Auth API
"""
import base64
import json
import mimetypes
import os
import re
import secrets
import signal
import socket
import subprocess
import time
import urllib.error
import urllib.request
import uuid
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse
import tin_api

ROOT_DIR = Path(__file__).resolve().parent
APPS_DIR = ROOT_DIR / "apps"
TIN_V2_DIR = APPS_DIR / "time-is-now-v2"
NOTES_DIR = APPS_DIR / "notes"
CONFIG_FILE = ROOT_DIR / "projects.json"
UPLOADS_DIR = Path(os.environ.get("UPLOADS_DIR", str(ROOT_DIR / "uploads"))).resolve()
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

PG_CONTAINER = os.environ.get("PG_CONTAINER", "personal-postgres")
PG_HOST = os.environ.get("PG_HOST", "").strip()
PG_PORT = os.environ.get("PG_PORT", "5432").strip()
PG_USER = os.environ.get("PG_USER", "postgres")
PG_PASSWORD = os.environ.get("PG_PASSWORD", "")
PG_DB = os.environ.get("PG_DB", "the_system")
AUTH_API_BASE = os.environ.get("AUTH_API_BASE", "http://127.0.0.1:3401")
AUTH_API_DLL = os.environ.get("AUTH_API_DLL")
PORT = int(os.environ.get("PORT", "8000"))

MIME_EXT = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/svg+xml": ".svg",
}


def sql_quote(val: str) -> str:
    s = "" if val is None else str(val)
    while True:
        tag = "q_" + secrets.token_hex(6)
        if f"${tag}$" not in s:
            return f"${tag}${s}${tag}$"


def run_psql(sql: str, json_out: bool = False) -> str:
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
        cmd.extend(["-t", "-A"])
    proc = subprocess.run(cmd, input=sql, text=True, capture_output=True, timeout=10, env=env)
    if proc.returncode != 0:
        raise RuntimeError(proc.stderr.strip() or "psql error")
    return proc.stdout.strip()


def port_open(port, host: str = "127.0.0.1", timeout: float = 0.25) -> bool:
    if not port:
        return False
    try:
        with socket.create_connection((host, int(port)), timeout=timeout):
            return True
    except OSError:
        return False


def get_ram_info():
    try:
        info = {}
        for line in Path("/proc/meminfo").read_text().splitlines():
            parts = line.split()
            if len(parts) >= 2:
                info[parts[0].rstrip(":")] = int(parts[1])
        total = info.get("MemTotal", 0)
        avail = info.get("MemAvailable", 0)
        used = max(0, total - avail)
        return {
            "totalGb": round(total / (1024 * 1024), 1),
            "usedGb": round(used / (1024 * 1024), 1),
            "availGb": round(avail / (1024 * 1024), 1),
            "pct": round((used / total) * 100) if total else 0,
        }
    except Exception:
        return None


def get_docker_dbs():
    # Direct Unix socket query (works inside Docker without installing docker CLI)
    sock_path = Path("/var/run/docker.sock")
    if sock_path.exists():
        try:
            with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as s:
                s.settimeout(2)
                s.connect(str(sock_path))
                s.sendall(b"GET /containers/json HTTP/1.0\r\nHost: localhost\r\n\r\n")
                chunks = []
                while True:
                    data = s.recv(65536)
                    if not data:
                        break
                    chunks.append(data)
            raw = b"".join(chunks).decode("utf-8", errors="replace")
            _, body = raw.split("\r\n\r\n", 1)
            containers = json.loads(body)
            rows = []
            for c in containers:
                img = c.get("Image", "")
                if any(k in img.lower() for k in ("postgres", "mysql", "redis", "mongo")):
                    name = (c.get("Names") or [""])[0].lstrip("/")
                    ports = ", ".join(
                        f"{p.get('IP', '')}:{p['PublicPort']}->{p['PrivatePort']}/{p['Type']}"
                        if p.get("PublicPort") else f"{p['PrivatePort']}/{p['Type']}"
                        for p in (c.get("Ports") or [])
                    )
                    rows.append({"name": name, "image": img, "ports": ports})
            return rows
        except Exception:
            pass
    try:
        out = subprocess.check_output(
            ["docker", "ps", "--format", "{{.Names}}|{{.Image}}|{{.Ports}}"],
            text=True, timeout=2
        )
        rows = []
        for line in out.strip().splitlines():
            parts = line.split("|")
            if len(parts) >= 3 and any(k in parts[1].lower() for k in ("postgres", "mysql", "redis", "mongo")):
                rows.append({"name": parts[0], "image": parts[1], "ports": parts[2]})
        return rows
    except Exception:
        return []


def load_config():
    return json.loads(CONFIG_FILE.read_text(encoding="utf-8"))


def check_auth():
    with urllib.request.urlopen(f"{AUTH_API_BASE}/api/health", timeout=2) as response:
        if response.status != 200:
            raise RuntimeError("Sign-in API is unavailable")


class HubHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def _send_json(self, code: int, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self):
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def _serve_file(self, base_dir: Path, rel_path: str, cache: str = "no-cache"):
        rel_path = rel_path.lstrip("/") or "index.html"
        target = (base_dir / rel_path).resolve()
        if target.is_dir():
            target = (target / "index.html").resolve()
        if not target.is_file() or (base_dir.resolve() not in target.parents and target != base_dir.resolve()):
            self.send_error(404, "File not found")
            return
        mime, _ = mimetypes.guess_type(str(target))
        if target.suffix == ".js":
            mime = "application/javascript; charset=utf-8"
        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mime or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache)
        self.end_headers()
        self.wfile.write(data)

    def _proxy_auth(self, method: str):
        target_url = f"{AUTH_API_BASE}{self.path}"
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length) if length > 0 else None
        headers = {}
        for h in ("Content-Type", "Cookie", "Authorization", "Accept"):
            if self.headers.get(h):
                headers[h] = self.headers.get(h)
        req = urllib.request.Request(target_url, data=body, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = resp.read()
                self.send_response(resp.status)
                for k, v in resp.headers.items():
                    if k.lower() in ("content-type", "set-cookie", "cache-control"):
                        self.send_header(k, v)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
        except urllib.error.HTTPError as err:
            data = err.read()
            self.send_response(err.code)
            for k, v in err.headers.items():
                if k.lower() in ("content-type", "set-cookie", "cache-control"):
                    self.send_header(k, v)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except Exception as exc:
            self._send_json(502, {"message": f"Auth service unavailable: {exc}", "status": "Error"})

    def do_GET(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        if any(part.startswith(".") for part in path.split("/")):
            self.send_error(404)
            return

        if path.startswith("/api/auth/"):
            self._proxy_auth("GET")
            return

        # Serve TimeIsNow v2 under /time-is-now/
        if path == "/time-is-now":
            self.send_response(302)
            self.send_header("Location", "/time-is-now/")
            self.end_headers()
            return
        if path.startswith("/time-is-now/"):
            rel = path[len("/time-is-now/"):]
            self._serve_file(TIN_V2_DIR, rel)
            return

        # Serve standalone LimePane Notes under /notes/
        if path == "/notes":
            self.send_response(302)
            self.send_header("Location", "/notes/")
            self.end_headers()
            return
        if path.startswith("/notes/"):
            rel = path[len("/notes/"):]
            self._serve_file(NOTES_DIR, rel)
            return

        if path.startswith("/api/tin/"):
            try:
                uid = int(self.headers.get("X-User-Id") or "1")
                res = tin_api.handle_tin_request("GET", path, {}, uid)
                if res:
                    self._send_json(*res)
                    return
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
                return

        # Serve uploaded images from UPLOADS_DIR
        if path.startswith("/uploads/"):
            fname = os.path.basename(path[len("/uploads/"):])
            self._serve_file(UPLOADS_DIR, fname, cache="public, max-age=86400")
            return

        if path == "/api/status":
            cfg = load_config()
            statuses = {}
            for p in cfg.get("projects", []):
                if p.get("bundled"):
                    statuses[p["id"]] = {"online": True, "activeUrl": p["url"]}
                else:
                    main_up = port_open(p.get("port"))
                    alt_up = port_open(p.get("altPort")) if p.get("altPort") else False
                    statuses[p["id"]] = {
                        "online": main_up or alt_up,
                        "activeUrl": p["url"] if main_up else (p.get("altUrl") if alt_up else p["url"]),
                    }
            self._send_json(200, {
                "name": cfg.get("name", "The Art of Everything"),
                "maxSlots": cfg.get("maxSlots", 4),
                "projects": cfg.get("projects", []),
                "statuses": statuses,
                "ram": get_ram_info(),
                "dbs": get_docker_dbs(),
            })
            return

        if path == "/api/health":
            try:
                run_psql("SELECT 1;")
                if AUTH_API_DLL:
                    check_auth()
                self._send_json(200, {"ok": True, "db": PG_DB, "uploads": str(UPLOADS_DIR)})
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

        if path == "/api/notes":
            try:
                sql = """
                SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json)
                FROM (
                  SELECT id, title, folder,
                         content_md AS content,
                         content_html AS html,
                         tags,
                         to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS "updatedAt"
                  FROM notes
                  ORDER BY updated_at DESC
                ) t;
                """
                raw = run_psql(sql, json_out=True) or "[]"
                self._send_json(200, json.loads(raw))
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
            return

        super().do_GET()

    def do_HEAD(self):
        path = unquote(urlparse(self.path).path)
        if any(part.startswith(".") for part in path.split("/")):
            self.send_error(404)
            return
        super().do_HEAD()

    def do_PUT(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        if path.startswith("/api/notes/"):
            note_id = path[len("/api/notes/"):].strip()
            if not re.match(r"^[a-zA-Z0-9_-]{1,80}$", note_id):
                self._send_json(400, {"error": "Invalid note id"})
                return
            try:
                data = self._read_json()
                sql = f"""
                INSERT INTO notes (id, title, folder, content_md, content_html, tags, updated_at)
                VALUES ({sql_quote(note_id)}, {sql_quote(data.get('title', 'Untitled'))},
                        {sql_quote(data.get('folder', 'Inbox'))}, {sql_quote(data.get('content', ''))},
                        {sql_quote(data.get('html', ''))}, {sql_quote(json.dumps(data.get('tags', [])))}::jsonb, NOW())
                ON CONFLICT (id) DO UPDATE SET
                  title = EXCLUDED.title, folder = EXCLUDED.folder,
                  content_md = EXCLUDED.content_md, content_html = EXCLUDED.content_html,
                  tags = EXCLUDED.tags, updated_at = NOW();
                """
                run_psql(sql)
                self._send_json(200, {"ok": True, "id": note_id})
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
            return
        self.send_error(404)

    def do_POST(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        if path.startswith("/api/auth/"):
            self._proxy_auth("POST")
            return

        if path.startswith("/api/tin/"):
            try:
                uid = int(self.headers.get("X-User-Id") or "1")
                res = tin_api.handle_tin_request("POST", path, self._read_json(), uid)
                if res:
                    self._send_json(*res)
                    return
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
                return

        if path == "/api/images":
            try:
                data = self._read_json()
                data_url = str(data.get("dataUrl", ""))
                file_name = os.path.basename(str(data.get("fileName", "image.png")))
                note_id = data.get("noteId")
                m = re.match(r"^data:(image/[a-zA-Z0-9.+-]+);base64,(.+)$", data_url, re.S)
                if not m:
                    self._send_json(400, {"error": "Expected base64 image dataUrl"})
                    return
                mime_type = m.group(1).lower()
                raw_bytes = base64.b64decode(m.group(2))
                if len(raw_bytes) > 15 * 1024 * 1024:
                    self._send_json(413, {"error": "Image too large (max 15 MB)"})
                    return
                ext = MIME_EXT.get(mime_type, ".png")
                img_id = str(uuid.uuid4())
                stored_name = f"{img_id}{ext}"
                (UPLOADS_DIR / stored_name).resolve().write_bytes(raw_bytes)
                url_path = f"/uploads/{stored_name}"
                note_sql = sql_quote(str(note_id)) if note_id else "NULL"
                sql = f"""
                INSERT INTO note_images (id, note_id, file_name, stored_name, url_path, mime_type, size_bytes)
                VALUES ({sql_quote(img_id)}, {note_sql}, {sql_quote(file_name)},
                        {sql_quote(stored_name)}, {sql_quote(url_path)}, {sql_quote(mime_type)}, {len(raw_bytes)});
                """
                run_psql(sql)
                self._send_json(201, {"id": img_id, "url": url_path, "fileName": file_name, "size": len(raw_bytes)})
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
            return

        if path.startswith("/api/start/"):
            pid = path[len("/api/start/"):].strip()
            cfg = load_config()
            proj = next((p for p in cfg.get("projects", []) if p["id"] == pid), None)
            if not proj or not proj.get("startCmd"):
                self._send_json(404, {"error": "Project or startCmd not found"})
                return
            try:
                subprocess.Popen(proj["startCmd"], shell=True, cwd=str(ROOT_DIR), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                self._send_json(200, {"ok": True, "id": pid})
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
            return
        self.send_error(404)

    def do_PATCH(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        if path.startswith("/api/tin/"):
            try:
                uid = int(self.headers.get("X-User-Id") or "1")
                res = tin_api.handle_tin_request("PATCH", path, self._read_json(), uid)
                if res:
                    self._send_json(*res)
                    return
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
                return
        self.send_error(404)

    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = unquote(parsed.path)
        if path.startswith("/api/tin/"):
            try:
                uid = int(self.headers.get("X-User-Id") or "1")
                res = tin_api.handle_tin_request("DELETE", path, {}, uid)
                if res:
                    self._send_json(*res)
                    return
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
                return
        if path.startswith("/api/notes/"):
            note_id = path[len("/api/notes/"):].strip()
            if not re.match(r"^[a-zA-Z0-9_-]{1,80}$", note_id):
                self._send_json(400, {"error": "Invalid note id"})
                return
            try:
                run_psql(f"DELETE FROM notes WHERE id = {sql_quote(note_id)};")
                self._send_json(200, {"ok": True})
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
            return
        self.send_error(404)


class HubServer(ThreadingHTTPServer):
    auth_process = None

    def service_actions(self):
        if self.auth_process is not None and self.auth_process.poll() is not None:
            raise RuntimeError("Sign-in API exited")

    def start_auth(self):
        # Keep the published API outside the web root and the live source mount.
        self.auth_process = subprocess.Popen(["dotnet", AUTH_API_DLL], cwd=Path(AUTH_API_DLL).parent)
        deadline = time.monotonic() + 90
        while time.monotonic() < deadline:
            self.service_actions()
            try:
                check_auth()
                return
            except OSError:
                time.sleep(0.5)
        raise RuntimeError("Sign-in API did not become ready")

    def stop_auth(self):
        if self.auth_process is None:
            return
        self.auth_process.terminate()
        try:
            self.auth_process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            self.auth_process.kill()
            self.auth_process.wait()


def handle_shutdown(signum, frame):
    raise SystemExit(0)


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, handle_shutdown)
    with HubServer(("0.0.0.0", PORT), HubHandler) as server:
        try:
            if AUTH_API_DLL:
                server.start_auth()
            print(f"LimePane Web running at http://localhost:{PORT}/ (bundled: /notes/, /time-is-now/, DB={PG_DB})")
            server.serve_forever()
        finally:
            server.stop_auth()
