# Lexis — Product Plan

**Goal:** ship Lexis as a working product in two forms from **one codebase**:

| Version | Databases | AI options |
|---|---|---|
| **Web** (hosted) | Cloud DBs only (Neon, Supabase, Atlas, RDS…) | Lexis Cloud AI · Own API key |
| **Desktop** (download) | Local + cloud DBs | Lexis Cloud AI · Private Local AI (Ollama) · Own API key |

Own API key providers: **OpenAI, Claude, Groq**.

**Rules for this plan**
- Working features first. UI polish comes **after** the product works end to end.
- Simple, proven tools only. No custom infrastructure.
- Every phase ends with something usable. Do not start a phase until the previous one meets its "Done when".
- Anything not in this file is out of scope (see [Not doing now](#not-doing-now)).

---

## Phase 0 — Clean & secure the base ✅

Fix what is unsafe or blocks both versions.

| # | Task | Where |
|---|---|---|
| 0.1 ✅ | Stop tracking the app DB: `git rm --cached backend/dbpro.db`, add `*.db` to `.gitignore`. Rotate any real DB passwords ever saved in it | repo |
| 0.2 ✅ | Encrypt saved connection passwords with `cryptography.Fernet`. Key from env var `ENCRYPTION_KEY` | `services/db_manager.py`, `models/connection.py` |
| 0.3 ✅ | Add `APP_MODE` (`web` / `desktop`), `CORS_ORIGINS`, `DATA_DIR` to settings; remove hardcoded CORS | `config.py`, `main.py` |
| 0.4 ✅ | Add `.env.example` listing every variable (no real values) | `backend/` |
| 0.5 ✅ | Safety guard before executing queries: block `DROP`/`TRUNCATE`, and `DELETE`/`UPDATE` without `WHERE`, unless the user confirms | `services/query_executor.py` |
| 0.6 ✅ | Smoke tests (pytest): connect + run query for Postgres and Mongo, AI generate-query endpoint | `backend/tests/` |

**Done when:** repo has no secrets or DB files, passwords are encrypted at rest, tests pass locally.

---

## Phase 1 — AI provider layer ✅

One switch that decides which AI model answers. Works on the current local setup right away.

| # | Task | Where |
|---|---|---|
| 1.1 ✅ | Provider layer with one `invoke()` interface: `groq`, `openai`, `claude`, `ollama` + `cloud` mode. AI config travels in each request's state (ready for per-user settings) | `ai/providers.py`, `ai/nodes.py` |
| 1.2 ✅ | Packages: official `openai` SDK (OpenAI, Groq and Ollama all speak this API) + official `anthropic` SDK. *Changed from LangChain wrappers: those forced a langchain-core 1.2→1.9 upgrade that risked breaking LangGraph* | `requirements.txt` |
| 1.3 ✅ | Default model per provider (user can override): Groq `openai/gpt-oss-120b` (unchanged), OpenAI `gpt-4.1-mini`, Claude `claude-opus-5-5` (Sonnet/Haiku in the list), Ollama `qwen2.5-coder:7b` | `ai/providers.py` |
| 1.4 ✅ | AI settings API: `GET/PUT /ai/settings`, `POST /ai/settings/test` (tests unsaved values), `DELETE /ai/settings/keys/{provider}` | `routers/ai_settings.py` |
| 1.5 ✅ | Keys stored encrypted (same Fernet as connections) in `ai_settings`; API only ever returns `…last4`. *Changed from OS keychain: one code path for web + desktop; Phase 3.3 moves the Fernet key itself into the keychain, which protects everything* | `models/ai_settings.py`, `services/ai_settings.py` |
| 1.6 ✅ | Ollama endpoints: `GET /ai/ollama/status`, `POST /ai/ollama/pull` (NDJSON progress stream). Desktop mode only | `routers/ai_settings.py` |
| 1.7 ✅ | AI Settings screen (Sparkles icon in left rail): 3 options, provider dropdown, key box, model, Test/Save, Ollama checklist + model download with progress bar | `views/AISettingsView.tsx` |

**Done when:** on the local setup you can switch between Groq, OpenAI, Claude and Ollama from the UI, and every AI feature (generate, fix, explain, optimize) works with each.

---

## Phase 2 — Web version (cloud databases)

| # | Task | Where |
|---|---|---|
| 2.1 | Auth: email + password, bcrypt hashing, JWT access token. Endpoints `/auth/register`, `/auth/login`, `/auth/me` | `routers/auth.py` |
| 2.2 | Every connection, history row and AI setting belongs to a `user_id`; all queries filter by it | `models/`, `services/` |
| 2.3 | Switch app DB from SQLite to Postgres (Neon free tier) via `DATABASE_URL`. SQLite stays for desktop | `config.py`, `database.py` |
| 2.4 | When `APP_MODE=web`: reject private/local hosts (`localhost`, `127.*`, `10.*`, `172.16–31.*`, `192.168.*`, `169.254.*`) | `services/db_manager.py` |
| 2.5 | Lexis Cloud AI: uses our server key; **50 requests/user/day**, counter in DB, resets daily. On limit → return clear message suggesting own key / desktop Local AI | `routers/ai.py`, `services/usage.py` |
| 2.6 | Global per-IP rate limit on auth + AI routes (`slowapi`) | `main.py` |
| 2.7 | Frontend: login/register pages, token in requests, 401 → login. Note on connect screen: "Web supports cloud databases. For local DBs, download the desktop app." | `frontend/src/` |
| 2.7b | API never returns saved passwords: `GET /connections` masks them; edit form keeps the old password when the field is left empty | `routers/connections.py`, `ConnectionModal.tsx` |
| 2.8 | Deploy: backend on Render (`render.yaml`), frontend on Vercel, Postgres on Neon. Set env vars in dashboards | infra |

**Done when:** a new person can register on the live URL, connect a cloud database, run queries and use Cloud AI (with the limit) or their own key — and cannot see anyone else's data.

---

## Phase 3 — Desktop app (local databases)

| # | Task | Where |
|---|---|---|
| 3.1 | Package backend as one executable with PyInstaller. Starts on `127.0.0.1` + a free port given by the app | `backend/`, `lexis.spec` |
| 3.2 | Tauri shell: loads built React app, starts backend as a sidecar on launch, stops it on exit | `desktop/` (new) |
| 3.3 | `APP_MODE=desktop`: SQLite + data in user app-data folder (`%APPDATA%/Lexis`, `~/Library/Application Support/Lexis`); encryption key stored in OS keychain | `config.py` |
| 3.4 | Login with the same web account (only needed for Cloud AI). Desktop calls the **web backend's** Cloud AI endpoint with the user's token — our AI key never ships in the app | `ai/providers.py` (`cloud` provider) |
| 3.5 | Ollama one-click setup: if Ollama missing → download official installer and launch it; then pull model with progress (from 1.6). If RAM < 8 GB → offer the 3B model | frontend + `routers/ai.py` |
| 3.6 | First launch default = Lexis Cloud AI if logged in; otherwise ask the user to pick one of the 3 options | frontend |

**Done when:** on a clean Windows PC, the installer runs, Lexis connects to a local Postgres/Mongo, and all 3 AI options work.

---

## Phase 4 — Release

| # | Task |
|---|---|
| 4.1 | GitHub Actions builds installers on tag push: Windows `.msi`, macOS `.dmg`, Linux `.AppImage`; attach to a GitHub Release |
| 4.2 | Website: "Try online" + "Download" buttons pointing to the latest release |
| 4.3 | Short README: install, supported databases, the 3 AI options, where data is stored |
| 4.4 | Error tracking with Sentry (backend + frontend, free tier) |
| 4.5 | Beta with 5–10 real users. Fix only bugs and blockers they hit |
| 4.6 | Public launch |

**Done when:** a stranger can find Lexis, use it online or install it, and report a bug that reaches us.

---

## Phase 5 — UI improvement (after launch)

Start only when Phases 0–4 are done. Polish AI Settings, onboarding, empty states and error messages based on beta feedback.

---

## Not doing now

Deliberately skipped until real users ask for them:

- Payments / Pro plan (keep the free daily limit only)
- Google/GitHub login (email + password is enough)
- Local agent / tunnel to reach local DBs from the web version
- Docker self-host package
- Code signing certificates (accept the SmartScreen warning for beta)
- Auto-updater (users download new releases from GitHub for now)
- Bundling Ollama or models inside the installer
- Teams, sharing, roles
- Usage analytics
- New database types beyond Postgres, MySQL, MongoDB, Oracle

---

## Order of work

```
Phase 0  →  Phase 1  →  Phase 2 (web live)  →  Phase 3 (desktop)  →  Phase 4 (release)  →  Phase 5 (UI)
```

Track progress by ticking task numbers (e.g. `0.1 ✅`) in this file.
