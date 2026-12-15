import hmac
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.config import settings
from app.database import init_db
from app.routers import ai, ai_settings, assistant, auth, cloud_ai, connections, history, query, schema, system
from app.services.rate_limit import limiter


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.check_web_secrets()
    await init_db()
    yield


# Web: no public API explorer (it maps every endpoint for anyone who looks).
_docs = {} if not settings.is_web else {"docs_url": None, "redoc_url": None, "openapi_url": None}
app = FastAPI(title=settings.APP_NAME, version="1.0.0", lifespan=lifespan, **_docs)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


@app.middleware("http")
async def require_desktop_token(request: Request, call_next):
    """Desktop app: the local API only answers the Lexis window (token from the app shell)."""
    if (
        settings.DESKTOP_TOKEN
        and request.method != "OPTIONS"
        and request.url.path.startswith("/api/")
        and request.url.path != "/api/health"
        and not hmac.compare_digest(request.headers.get("x-lexis-token", ""), settings.DESKTOP_TOKEN)
    ):
        return JSONResponse({"detail": "Forbidden"}, status_code=403)
    return await call_next(request)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    """API responses are JSON for our own frontend: never sniffed, framed or cached."""
    response = await call_next(request)
    h = response.headers
    h.setdefault("X-Content-Type-Options", "nosniff")
    h.setdefault("X-Frame-Options", "DENY")
    h.setdefault("Referrer-Policy", "no-referrer")
    h.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    if request.url.path.startswith("/api/"):
        h.setdefault("Cache-Control", "no-store")  # results and settings never sit in a shared cache
    if settings.is_web:
        h.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    return response


# Added last = outermost, so CORS headers are also set on the 403 above.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(connections.router)
app.include_router(query.router)
app.include_router(history.router)
app.include_router(schema.router)
app.include_router(ai.router)
app.include_router(ai_settings.router)
app.include_router(assistant.router)
app.include_router(cloud_ai.router)
app.include_router(system.router)


@app.get("/api/health")
async def health():
    return {"status": "ok"}


@app.get("/api/status")
async def status():
    # The frontend reads app_mode to decide whether to show the login screen.
    return {"status": "ok", "app_mode": settings.APP_MODE}
