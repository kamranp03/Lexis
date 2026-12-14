"""Desktop helpers for the app window."""
import webbrowser
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.config import settings
from app.services.auth import CurrentUser, get_current_user

router = APIRouter(prefix="/api/system", tags=["system"])


def _allowed_hosts() -> set[str]:
    return {"ollama.com", "www.ollama.com", urlsplit(settings.LEXIS_WEB_URL).hostname or ""}


class OpenUrl(BaseModel):
    url: str


@router.post("/open-url")
async def open_url(data: OpenUrl, user: CurrentUser = Depends(get_current_user)):
    """Open a link in the user's browser. Only a few known https sites (never arbitrary URLs/files)."""
    if settings.is_web:
        raise HTTPException(404, "Not found")
    parts = urlsplit(data.url)
    if parts.scheme != "https" or parts.hostname not in _allowed_hosts():
        raise HTTPException(400, "This link can't be opened.")
    webbrowser.open(data.url)
    return {"ok": True}
