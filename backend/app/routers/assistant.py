"""In-app assistant: product help through the user's chosen AI (Settings > AI).

Sends the guide (ai/help_guide.py) and the chat only. Never schema, rows or connections.
Each question counts as one Lexis Cloud AI request when Cloud AI is the chosen option.
"""
import asyncio
from typing import Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.help_guide import SYSTEM_PROMPT
from app.ai.providers import build_llm, friendly_error
from app.database import get_db
from app.services.ai_settings import current_llm_config
from app.services.auth import CurrentUser, get_current_user
from app.services.rate_limit import limiter

router = APIRouter(prefix="/api/assistant", tags=["assistant"])

MAX_TURNS = 12  # older turns are dropped; help questions rarely need more context


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4_000)


class AskRequest(BaseModel):
    messages: list[Turn] = Field(min_length=1, max_length=40)


class AskResponse(BaseModel):
    answer: str | None = None
    error: str | None = None


@router.post("/ask", response_model=AskResponse)
@limiter.limit("20/minute")
async def ask(
    request: Request, data: AskRequest,
    db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user),
):
    turns = data.messages[-MAX_TURNS:]
    if turns[-1].role != "user":
        return AskResponse(error="Ask a question first.")
    # Some providers require the conversation to start with the user.
    while turns and turns[0].role != "user":
        turns = turns[1:]
    messages = [{"role": "system", "content": SYSTEM_PROMPT}] + [t.model_dump() for t in turns]
    try:
        llm = build_llm(await current_llm_config(db, user.id), temperature=0.3)
        resp = await asyncio.to_thread(llm.invoke, messages)
    except Exception as e:
        return AskResponse(error=friendly_error(e))
    answer = resp.content.strip()
    return AskResponse(answer=answer) if answer else AskResponse(error="No answer came back. Try again.")
