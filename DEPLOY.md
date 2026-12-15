# Deploying the Lexis web version

Backend on **Render**, frontend on **Vercel**, app database on **Neon** (all have free tiers).
The web version only connects to databases on the internet; local databases need the desktop app.

## 1. Database (Neon)
1. Create a project at neon.tech.
2. Copy the **unpooled** connection string (`DATABASE_URL_UNPOOLED` if you used `neon init`; in the console, turn *Connection pooling* off). The pooled one goes through PgBouncer, which breaks asyncpg's prepared statements. Lexis converts `?sslmode=require` for the async driver itself.

## 2. Secrets
Generate once and store them somewhere safe (password manager):

```bash
cd backend
venv-win/Scripts/python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"   # ENCRYPTION_KEY
venv-win/Scripts/python -c "import secrets; print(secrets.token_urlsafe(48))"                                  # JWT_SECRET
```

> **Never change or lose `ENCRYPTION_KEY`** after users save connections: their saved passwords and API keys become unreadable.
> Changing `JWT_SECRET` only logs everyone out.

## 3. Backend (Render)
`render.yaml` defines the service. If you create it by hand instead: root directory `backend`, build `pip install -r requirements.txt`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips="*"`, health check `/api/health`.

In the Render dashboard set (plus `PYTHON_VERSION=3.11.9`, `APP_MODE=web`, `CLOUD_AI_DAILY_LIMIT=50` if not using `render.yaml`):

| Variable | Value |
|---|---|
| `DATABASE_URL` | Neon **unpooled** connection string |
| `ENCRYPTION_KEY` | from step 2 |
| `JWT_SECRET` | from step 2 |
| `CORS_ORIGINS` | your Vercel URL, e.g. `https://lexis.vercel.app` (no trailing slash) |
| `GROQ_API_KEY` | Groq key for Lexis Cloud AI (leave empty to disable Cloud AI) |

`APP_MODE=web` and `CLOUD_AI_DAILY_LIMIT=50` come from `render.yaml`.
The server refuses to start if `DATABASE_URL`, `ENCRYPTION_KEY` or `JWT_SECRET` is missing.
Tables are created automatically on first start.

## 4. Frontend (Vercel)
- Root directory: `frontend`
- Environment variable: `VITE_API_URL` = your Render URL, e.g. `https://smartquery-backend.onrender.com`
- `vercel.json` makes `/app` work on refresh.

## 5. Smoke test after each deploy
1. Open `<vercel-url>/app` → login screen appears.
2. Create an account.
3. Add a connection with `localhost` → clear "use the desktop app" error.
4. Add a real cloud database (e.g. a second Neon database) → **Test** succeeds → run `SELECT 1`.
5. AI Settings → Lexis Cloud AI → **Test** → ✓, and "Used today" counts up after an AI action.
6. Log out → log in again → your connection is still there.
7. Open a private window, create a second account → it sees no connections from the first.

## Gotchas we hit on the first deploy
- Paste env values **without quotes**. Render keeps them literally, and a quoted `DATABASE_URL` fails at startup.
- Use Neon's **unpooled** URL (host without `-pooler`).
- In Vercel, add `VITE_API_URL` as type **Config**, not Secret. It is built into the public page. Changing it needs a **Redeploy**.
- `frontend/vercel.json` sets a Content-Security-Policy whose `connect-src` names the backend URL. If the backend URL changes, update it there too, or the app can't reach the API.
- Copy the Render URL from the service page, don't retype it (`l` vs `1`).
- Vercel won't save a new production branch until that branch has a deployment: push to it first.
- If the page says "Can't reach the Lexis server", check `<render-url>/api/status` first, then `CORS_ORIGINS`.

## Tests
```bash
cd backend
venv-win/Scripts/python -m pytest            # desktop mode
venv-win/Scripts/python -m pytest tests_web  # web mode (SQLite)
# Against Postgres (needs asyncpg to load; it is blocked on some Windows machines, works on Linux/Render):
TEST_WEB_DATABASE_URL=postgresql://... python -m pytest tests_web
```
