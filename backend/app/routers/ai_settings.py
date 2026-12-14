"""AI Settings + Ollama setup endpoints."""
import asyncio
import json
import os
import shutil
import sys
import time
from pathlib import Path

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.providers import (
    OWN_KEY_PROVIDERS, PROVIDERS, AIConfigError, build_llm, default_model, friendly_error,
)
from app.config import settings
from app.database import get_db
from app.services import ai_settings as svc
from app.services.auth import CurrentUser, get_current_user
from app.services.rate_limit import limiter
from app.services.usage import used_today

router = APIRouter(prefix="/api/ai", tags=["ai-settings"])


# ---------------------------------------------------------------------------
# Settings
# ---------------------------------------------------------------------------
def _settings_response(row, cloud_used: int) -> dict:
    keys = svc.keys_of(row)
    return {
        "mode": row.mode,
        "own_key_provider": row.own_key_provider,
        "models": {p: svc.models_of(row).get(p) or "" for p in PROVIDERS},
        # Never return keys, only whether one is saved + last 4 chars
        "saved_keys": {p: (f"…{keys[p][-4:]}" if keys.get(p) else None) for p in OWN_KEY_PROVIDERS},
        "cloud_usage": {"used": cloud_used, "limit": settings.CLOUD_AI_DAILY_LIMIT},
        "options": {
            "cloud_available": bool(settings.GROQ_API_KEY),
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
    return _settings_response(await svc.load(db, user.id), await used_today(db, user.id))


@router.put("/settings")
async def update_settings(
    data: svc.AISettingsUpdate, db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user),
):
    try:
        row = await svc.save(db, user.id, data)
    except AIConfigError as e:
        raise HTTPException(400, str(e))
    return _settings_response(row, await used_today(db, user.id))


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
        llm = build_llm(cfg, temperature=0)
        reply = await asyncio.to_thread(
            llm.invoke, [{"role": "user", "content": "Reply with exactly: OK"}]
        )
        return {
            "ok": True,
            "message": f"Connected to {PROVIDERS[cfg.provider]['label']} ({cfg.model}).",
            "reply": reply.content.strip()[:100],
            "latency_ms": int((time.time() - start) * 1000),
        }
    except Exception as e:
        return {"ok": False, "message": friendly_error(e)}


@router.delete("/settings/keys/{provider}")
async def delete_key(provider: str, db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user)):
    if provider not in OWN_KEY_PROVIDERS:
        raise HTTPException(400, "Unknown provider")
    return _settings_response(await svc.remove_key(db, user.id, provider), await used_today(db, user.id))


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
        "download_url": "https://ollama.com/download",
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
