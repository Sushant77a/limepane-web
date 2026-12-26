# LimePane Web

A lightweight, self-hosted personal workspace hub styled with obsidian glass panels and electric lime accents — running multiple bundled web apps behind one port (`8000`), one PostgreSQL container, and one Single Sign-On session.

## Included Apps
- **LimePane Hub (`/`)** — Fast command center with live system RAM & Docker DB status.
- **Notes (`/notes/`)** — Obsidian-style WYSIWYG + Markdown vault with nested color-coded folders, autosave, graph view, and image uploads backed by PostgreSQL.
- **TimeIsNow v2 (`/time-is-now/`)** — Slim daily life OS (`Today`, `Todos`, `Habits & Goals`, `Finance`, `Journal`) backed by 6 clean `tin_*` PostgreSQL tables.

## Quick Start (Docker)
```bash
cp .env.example .env
# Edit .env with your own passwords / JWT secret
docker compose up -d --build
```
Open `http://localhost:8000/`.
