"""AI Settings + Ollama setup endpoints."""
import asyncio
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import lexis_cloud
from app.ai.providers import (
    OWN_KEY_PROVIDERS, PROVIDERS, AIConfigError, build_llm, default_model, friendly_error,
)
from app.config import settings
from app.database import get_db
from app.services import ai_settings as svc
from app.services.auth import CurrentUser, get_current_user
from app.services.rate_limit import limiter
from app.services.system_info import total_ram_gb
from app.services.usage import used_today

router = APIRouter(prefix="/api/ai", tags=["ai-settings"])


# ---------------------------------------------------------------------------
# Settings
# ---------------------------------------------------------------------------
async def _settings_response(db: AsyncSession, user_id: int, row) -> dict:
    keys = svc.keys_of(row)
    if settings.is_web:
        cloud_account = None
        cloud_usage = {"used": await used_today(db, user_id), "limit": settings.CLOUD_AI_DAILY_LIMIT}
    else:
        # Desktop: Cloud AI runs on the web server with the user's Lexis account
        token = keys.get(svc.CLOUD_TOKEN)
        cloud_account = {"email": keys.get(svc.CLOUD_EMAIL, "")} if token else None
        cloud_usage = (await lexis_cloud.usage(token) if token else None) or {"used": None, "limit": None}
    return {
        "mode": row.mode,
        "own_key_provider": row.own_key_provider,
        "models": {p: svc.models_of(row).get(p) or "" for p in PROVIDERS},
        # Never return keys, only whether one is saved + last 4 chars
        "saved_keys": {p: (f"…{keys[p][-4:]}" if keys.get(p) else None) for p in OWN_KEY_PROVIDERS},
        "cloud_usage": cloud_usage,
        "cloud_account": cloud_account,
        "options": {
            "cloud_available": bool(settings.GROQ_API_KEY) if settings.is_web else True,
            "cloud_needs_login": not settings.is_web,
            "local_allowed": settings.APP_MODE == "desktop",
        },
        "providers": {
            p: {"label": meta["label"], "models": meta["models"], "default_model": default_model(p),
                "key_hint": meta["key_hint"]}
            for p, meta in PROVIDERS.items()
        },
    }


@router.get("/settings")
async def get_settings(db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user)):
    return await _settings_response(db, user.id, await svc.load(db, user.id))


@router.put("/settings")
async def update_settings(
    data: svc.AISettingsUpdate, db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user),
):
    try:
        row = await svc.save(db, user.id, data)
    except AIConfigError as e:
        raise HTTPException(400, str(e))
    return await _settings_response(db, user.id, row)


@router.post("/settings/test")
@limiter.limit("10/minute")
async def test_settings(
    request: Request, data: svc.AISettingsUpdate,
    db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user),
):
    """Send one tiny prompt with the given (unsaved) settings. Always 200; check `ok`."""
    start = time.time()
    try:
        cfg = svc.config_for(await svc.load(db, user.id), data)
        if not settings.is_web:
            cfg = await svc.start_request(db, user.id, cfg)  # desktop Cloud AI: counts as 1 request
        llm = build_llm(cfg, temperature=0)
        reply = await asyncio.to_thread(
            llm.invoke, [{"role": "user", "content": "Reply with exactly: OK"}]
        )
        return {
            "ok": True,
            "message": (
                "Connected to Lexis Cloud AI." if cfg.provider == "lexis_cloud"
                else f"Connected to {PROVIDERS[cfg.provider]['label']} ({cfg.model})."
            ),
            "reply": reply.content.strip()[:100],
            "latency_ms": int((time.time() - start) * 1000),
        }
    except Exception as e:
        return {"ok": False, "message": friendly_error(e)}


@router.delete("/settings/keys/{provider}")
async def delete_key(provider: str, db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user)):
    if provider not in OWN_KEY_PROVIDERS:
        raise HTTPException(400, "Unknown provider")
    return await _settings_response(db, user.id, await svc.remove_key(db, user.id, provider))


# ---------------------------------------------------------------------------
# Desktop: sign in to the Lexis web account (only used for Cloud AI)
# ---------------------------------------------------------------------------
class CloudLogin(BaseModel):
    email: str
    password: str


@router.post("/cloud/login")
@limiter.limit("10/minute")
async def cloud_login(
    request: Request, data: CloudLogin,
    db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user),
):
    _require_desktop()
    email = data.email.strip().lower()
    try:
        token = await lexis_cloud.login(email, data.password)
    except AIConfigError as e:
        raise HTTPException(400, str(e))
    return await _settings_response(db, user.id, await svc.set_cloud_account(db, user.id, token, email))


@router.post("/cloud/logout")
async def cloud_logout(db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user)):
    _require_desktop()
    return await _settings_response(db, user.id, await svc.set_cloud_account(db, user.id, None))


# ---------------------------------------------------------------------------
# Ollama (desktop only)
# ---------------------------------------------------------------------------
def _require_desktop():
    if settings.APP_MODE != "desktop":
        raise HTTPException(400, "Private Local AI is only available in the desktop app.")


def _ollama_installed() -> bool:
    if shutil.which("ollama"):
        return True
    candidates = []
    if sys.platform == "win32":
        candidates.append(Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "Ollama" / "ollama.exe")
    elif sys.platform == "darwin":
        candidates.append(Path("/Applications/Ollama.app"))
    return any(p.exists() for p in candidates)


@router.get("/ollama/status")
async def ollama_status(user: CurrentUser = Depends(get_current_user)):
    _require_desktop()
    recommended = default_model("ollama")
    status = {
        "installed": _ollama_installed(),
        "running": False,
        "version": None,
        "models": [],
        "recommended_model": recommended,
        "has_recommended": False,
        "ram_gb": total_ram_gb(),
        "download_url": "https://ollama.com/download",
        "can_auto_install": sys.platform == "win32",
    }
    try:
        async with httpx.AsyncClient(base_url=settings.OLLAMA_URL, timeout=3) as client:
            version = (await client.get("/api/version")).json()
            tags = (await client.get("/api/tags")).json()
        status["running"] = True
        status["installed"] = True
        status["version"] = version.get("version")
        status["models"] = [m["name"] for m in tags.get("models", [])]
        status["has_recommended"] = recommended in status["models"]
    except (httpx.HTTPError, ValueError):
        pass
    return status


class PullRequest(BaseModel):
    model: str = ""


@router.post("/ollama/pull")
async def ollama_pull(data: PullRequest, user: CurrentUser = Depends(get_current_user)):
    """Download a model. Streams Ollama's progress as NDJSON lines:
    {"status": "...", "total": bytes, "completed": bytes} ... {"status": "success"}"""
    _require_desktop()
    model = data.model.strip() or default_model("ollama")

    async def stream():
        try:
            async with httpx.AsyncClient(base_url=settings.OLLAMA_URL, timeout=None) as client:
                async with client.stream("POST", "/api/pull", json={"model": model, "stream": True}) as resp:
                    if resp.status_code != 200:
                        body = (await resp.aread()).decode(errors="replace")
                        yield json.dumps({"error": body or f"Ollama error {resp.status_code}"}) + "\n"
                        return
                    async for line in resp.aiter_lines():
                        if line.strip():
                            yield line + "\n"
        except httpx.HTTPError:
            yield '{"error": "Ollama is not running. Start Ollama and try again."}\n'

    return StreamingResponse(stream(), media_type="application/x-ndjson")


# Official Windows installer (per-user install, no admin needed; starts Ollama when done)
OLLAMA_WINDOWS_INSTALLER = "https://ollama.com/download/OllamaSetup.exe"
_install_lock = asyncio.Lock()


@router.post("/ollama/install")
async def ollama_install(user: CurrentUser = Depends(get_current_user)):
    """Windows: download the official Ollama installer and run it. Streams NDJSON:
    {"status": "downloading", "total", "completed"} ... {"status": "installing"}
    Other systems: the app opens the download page instead (can_auto_install = false)."""
    _require_desktop()
    if sys.platform != "win32":
        raise HTTPException(400, "Automatic install is only available on Windows. Download Ollama from ollama.com.")
    if _install_lock.locked():
        raise HTTPException(409, "Ollama is already being installed.")

    async def stream():
        async with _install_lock:
            target = settings.DATA_DIR / "downloads" / "OllamaSetup.exe"
            target.parent.mkdir(parents=True, exist_ok=True)
            partial = target.with_suffix(".part")
            try:
                async with httpx.AsyncClient(timeout=httpx.Timeout(60, read=120), follow_redirects=True) as client:
                    async with client.stream("GET", OLLAMA_WINDOWS_INSTALLER) as resp:
                        resp.raise_for_status()
                        total = int(resp.headers.get("content-length") or 0)
                        done, last = 0, 0.0
                        with partial.open("wb") as f:
                            async for chunk in resp.aiter_bytes(1 << 20):
                                f.write(chunk)
                                done += len(chunk)
                                if time.time() - last > 0.5:
                                    last = time.time()
                                    yield json.dumps({"status": "downloading", "total": total, "completed": done}) + "\n"
                partial.replace(target)
            except (httpx.HTTPError, OSError):
                partial.unlink(missing_ok=True)
                yield json.dumps({"error": "Download failed. Check your internet connection and try again."}) + "\n"
                return
            try:
                # /SILENT: shows only a progress window; Ollama starts by itself afterwards.
                subprocess.Popen([str(target), "/SILENT"], close_fds=True)
            except OSError as e:
                yield json.dumps({"error": f"Could not start the installer: {e}"}) + "\n"
                return
            yield json.dumps({"status": "installing"}) + "\n"

    return StreamingResponse(stream(), media_type="application/x-ndjson")
