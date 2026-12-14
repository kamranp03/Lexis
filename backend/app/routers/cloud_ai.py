"""Lexis Cloud AI for the desktop app (served by the web backend only).

The desktop app never ships our AI key. For each question it:
  1. POST /api/cloud-ai/start  → counts 1 request against the daily limit, returns a 10-minute ticket
  2. POST /api/cloud-ai/chat   → one model call (a question can need a few), needs that ticket
"""
import asyncio
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.providers import AIConfigError, build_llm, cloud_config, friendly_error
from app.config import settings
from app.database import get_db
from app.services.auth import CurrentUser, check_ticket, create_ticket, get_current_user
from app.services.rate_limit import limiter
from app.services.usage import consume_cloud_request, used_today

router = APIRouter(prefix="/api/cloud-ai", tags=["cloud-ai"])

TICKET_TYPE = "cloud_ai"
TICKET_MINUTES = 10
MAX_TOTAL_CHARS = 150_000  # schema context + question; keeps one call within reason


def _require_web() -> None:
    if not settings.is_web:
        raise HTTPException(404, "Not found")


async def _usage(db: AsyncSession, user_id: int) -> dict:
    return {"used": await used_today(db, user_id), "limit": settings.CLOUD_AI_DAILY_LIMIT}


@router.get("/usage")
async def usage(db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user)):
    _require_web()
    return await _usage(db, user.id)


@router.post("/start")
@limiter.limit("30/minute")
async def start(request: Request, db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user)):
    _require_web()
    try:
        cloud_config()  # fails if this server has no AI key
        await consume_cloud_request(db, user.id)
    except AIConfigError as e:
        raise HTTPException(400, str(e))
    return {"ticket": create_ticket(user.id, TICKET_TYPE, TICKET_MINUTES), **await _usage(db, user.id)}


class ChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    ticket: str
    messages: list[ChatMessage] = Field(min_length=1, max_length=20)
    temperature: float = Field(0.6, ge=0, le=1)


@router.post("/chat")
@limiter.limit("40/minute")
async def chat(request: Request, data: ChatRequest, user: CurrentUser = Depends(get_current_user)):
    _require_web()
    check_ticket(data.ticket, user.id, TICKET_TYPE)
    if sum(len(m.content) for m in data.messages) > MAX_TOTAL_CHARS:
        raise HTTPException(400, "Request too large for Lexis Cloud AI.")
    try:
        llm = build_llm(cloud_config(), data.temperature)
        resp = await asyncio.to_thread(llm.invoke, [m.model_dump() for m in data.messages])
    except AIConfigError as e:
        raise HTTPException(400, str(e))
    except Exception as e:
        raise HTTPException(502, friendly_error(e))
    return {"content": resp.content}
