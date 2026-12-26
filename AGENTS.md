# AGENTS.md — LimePaneWeb (PUBLIC Sibling Repo)

## Sibling Repository Relationship
- **This repo (`LimePaneWeb-public`)** is the **PUBLIC** open-source version.
- **Private sibling (`../the-art-of-everything`)** is the full personal workspace (`Sushant77a/LimePaneWeb`, **PRIVATE**) which also contains `apps/the-system/`, `remotion-studio/`, and private study assets.

## Strict Rules for This Public Repo
1. **NEVER copy or commit `apps/the-system/` or `the-system.webp` here** — those stay strictly in the private sibling (`../the-art-of-everything`).
2. **NEVER commit `.env`, real passwords, JWT secrets, or personal paths (`/home/sushant/...`).** Use `.env.example` and relative paths (`./uploads`).
3. **Syncing changes:** When making improvements to shared modules (`index.html`, `styles.css`, `app.js`, `apps/notes/`, `apps/time-is-now-v2/`, `server.py`, `tin_api.py`), remember to keep the private sibling (`../the-art-of-everything`) in sync as well — while keeping `/the-system/` routes out of this repo.
