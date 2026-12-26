# LimePane Web

A lightweight, self-hosted personal workspace hub — running multiple bundled web apps behind one port (`8000`), one PostgreSQL container, and one Single Sign-On session.

![LimePane Web Hub — The Art of Everything](screenshots/hub.png)

## Included Apps
- **LimePane Hub (`/`)** — Fast command center (`Ctrl+K` search, live status, shared SSO).
- **Notes (`/notes/`)** — Obsidian-style WYSIWYG + Markdown vault with nested color-coded folders, autosave, graph view, and image uploads backed by PostgreSQL.
- **TimeIsNow v2 (`/time-is-now/`)** — Slim daily life OS (`Today`, `Todos`, `Habits & Goals`, `Finance`, `Journal`) backed by 6 clean `tin_*` PostgreSQL tables.

### Screenshots

**Notes Vault**

![LimePane Notes — Obsidian-style WYSIWYG vault with color-coded nested folders](screenshots/notes.png)

**TimeIsNow v2**

![TimeIsNow v2 — Daily dashboard for todos, habits, goals, and finance](screenshots/time-is-now.png)

## Quick Start (Docker)
```bash
cp .env.example .env
# Edit .env with your own passwords / JWT secret
docker compose up -d --build
```
Open `http://localhost:8000/`.
