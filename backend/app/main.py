from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.config import settings
from app.database import init_db
from app.routers import ai, ai_settings, auth, connections, history, query, schema
from app.services.rate_limit import limiter


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.check_web_secrets()
    await init_db()
    yield


app = FastAPI(title=settings.APP_NAME, version="1.0.0", lifespan=lifespan)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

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


@app.get("/api/health")
async def health():
    return {"status": "ok"}


@app.get("/api/status")
async def status():
    # The frontend reads app_mode to decide whether to show the login screen.
    return {"status": "ok", "app_mode": settings.APP_MODE}
