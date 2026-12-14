"""Desktop side of Lexis Cloud AI: talks to the web backend with the user's account.

The user signs in once (AI Settings); we keep their login token encrypted in the
local database and send it to the web backend. See routers/cloud_ai.py.
"""
import httpx

from app.ai.providers import AIConfigError, LLMConfig, LLMResponse
from app.config import settings

SIGN_IN_AGAIN = "Your Lexis account session expired. Sign in again in AI Settings."
# The free web server sleeps when idle; the first request can take ~50 s.
_TIMEOUT = httpx.Timeout(120, connect=60)


def _url(path: str) -> str:
    return settings.LEXIS_CLOUD_URL.rstrip("/") + path


def _auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def _check(resp: httpx.Response) -> dict:
    if resp.status_code == 200:
        return resp.json()
    try:
        detail = resp.json().get("detail")
    except ValueError:
        detail = None
    if resp.status_code == 401:
        raise AIConfigError(SIGN_IN_AGAIN)
    if resp.status_code == 429:
        raise AIConfigError("Too many Lexis Cloud AI requests. Wait a minute and try again.")
    if resp.status_code in (400, 502) and isinstance(detail, str):
        raise AIConfigError(detail)
    raise AIConfigError(f"Lexis Cloud AI error ({resp.status_code}). Try again later.")


def _unreachable() -> AIConfigError:
    return AIConfigError("Could not reach Lexis Cloud AI. Check your internet connection.")


async def login(email: str, password: str) -> str:
    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            resp = await client.post(_url("/api/auth/login"), json={"email": email, "password": password})
    except httpx.HTTPError:
        raise _unreachable()
    if resp.status_code == 401:
        raise AIConfigError("Wrong email or password.")
    return _check(resp)["token"]


async def start(token: str) -> str:
    """Count one question against the daily limit; returns the ticket for its model calls."""
    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            resp = await client.post(_url("/api/cloud-ai/start"), headers=_auth(token))
    except httpx.HTTPError:
        raise _unreachable()
    return _check(resp)["ticket"]


async def usage(token: str) -> dict | None:
    """Today's usage, or None if the server is slow/unreachable (settings screen must stay fast)."""
    try:
        async with httpx.AsyncClient(timeout=4) as client:
            resp = await client.get(_url("/api/cloud-ai/usage"), headers=_auth(token))
        return resp.json() if resp.status_code == 200 else None
    except (httpx.HTTPError, ValueError):
        return None


class LexisCloudLLM:
    """ChatLLM that runs each call on the web backend (sync: agent nodes run in threads)."""

    def __init__(self, cfg: LLMConfig, temperature: float):
        if not cfg.ticket:
            raise AIConfigError("Lexis Cloud AI request was not started.")
        self._token = cfg.api_key
        self._ticket = cfg.ticket
        self._temperature = temperature

    def invoke(self, messages: list[dict]) -> LLMResponse:
        try:
            resp = httpx.post(
                _url("/api/cloud-ai/chat"),
                headers=_auth(self._token),
                json={"ticket": self._ticket, "messages": messages, "temperature": self._temperature},
                timeout=_TIMEOUT,
            )
        except httpx.HTTPError:
            raise _unreachable()
        return LLMResponse(content=_check(resp)["content"])
