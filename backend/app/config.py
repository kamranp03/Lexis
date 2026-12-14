import os
import sys
from pathlib import Path
from typing import Literal
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent

# True inside the packaged desktop app (PyInstaller build)
FROZEN = getattr(sys, "frozen", False)


def user_data_dir() -> Path:
    """Per-user app data folder: %APPDATA%/Lexis, ~/Library/Application Support/Lexis, ~/.local/share/Lexis."""
    if sys.platform == "win32":
        root = Path(os.environ.get("APPDATA") or Path.home() / "AppData" / "Roaming")
    elif sys.platform == "darwin":
        root = Path.home() / "Library" / "Application Support"
    else:
        root = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share")
    return root / "Lexis"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(BASE_DIR / ".env", BASE_DIR / ".env.local"),
        extra="ignore",
    )

    APP_NAME: str = "Lexis"

    # "desktop" = single user on their own machine (local DBs allowed, no login)
    # "web"     = hosted, multi-user (cloud DBs only, login required)
    APP_MODE: Literal["desktop", "web"] = "desktop"

    # Comma-separated list of allowed frontend origins
    CORS_ORIGINS: str = "http://localhost:5173"

    # Folder for local app data (SQLite DB). Packaged app: the per-user app data folder.
    DATA_DIR: Path = user_data_dir() if FROZEN else BASE_DIR

    # Desktop: where the generated encryption key lives. "keychain" = OS keychain
    # (Windows Credential Manager / macOS Keychain), "file" = DATA_DIR/.secret_key.
    KEY_STORE: Literal["keychain", "file"] = "keychain" if FROZEN else "file"

    # Desktop: random token set by the app shell; every API call must send it
    # (X-Lexis-Token) so other programs / web pages can't use the local API.
    DESKTOP_TOKEN: str = ""

    # Desktop: web backend that serves Lexis Cloud AI (our AI key never ships in the app)
    LEXIS_CLOUD_URL: str = "https://lexis-mhl7.onrender.com"
    # Desktop: the website (sign-up page), one of the links the app may open
    LEXIS_WEB_URL: str = "https://lexis-seven-red.vercel.app"

    # Empty → SQLite file inside DATA_DIR. Web: Postgres URL (e.g. from Neon)
    DATABASE_URL: str = ""

    # Fernet key used to encrypt saved connection configs and API keys.
    # Required in web mode. In desktop mode it is generated on first run if empty.
    ENCRYPTION_KEY: str = ""

    # Signs login tokens. Required in web mode.
    JWT_SECRET: str = ""
    JWT_EXPIRE_DAYS: int = 7

    # Server key used for "Lexis Cloud AI"
    GROQ_API_KEY: str = ""
    # Cloud AI requests per user per day (UTC). 0 = unlimited
    CLOUD_AI_DAILY_LIMIT: int = 50

    # Local Ollama server (desktop mode only)
    OLLAMA_URL: str = "http://localhost:11434"

    @property
    def is_web(self) -> bool:
        return self.APP_MODE == "web"

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def database_url(self) -> str:
        if not self.DATABASE_URL:
            return f"sqlite+aiosqlite:///{self.DATA_DIR / 'dbpro.db'}"
        return _async_postgres_url(self.DATABASE_URL)

    def check_web_secrets(self) -> None:
        """Fail fast on startup instead of on the first request."""
        if not self.is_web:
            return
        missing = [n for n in ("ENCRYPTION_KEY", "JWT_SECRET", "DATABASE_URL") if not getattr(self, n)]
        if missing:
            raise RuntimeError(f"APP_MODE=web requires: {', '.join(missing)}")
        if len(self.JWT_SECRET) < 32:
            raise RuntimeError("JWT_SECRET must be at least 32 characters")


def _async_postgres_url(url: str) -> str:
    """Neon/Render give `postgres(ql)://...?sslmode=require`; asyncpg needs
    `postgresql+asyncpg://...?ssl=require` and rejects libpq-only params."""
    parts = urlsplit(url)
    if parts.scheme not in ("postgres", "postgresql"):
        return url  # already has a driver (or isn't Postgres)
    query = []
    for k, v in parse_qsl(parts.query):
        if k == "sslmode":
            query.append(("ssl", v))
        elif k in ("channel_binding",):
            continue
        else:
            query.append((k, v))
    return urlunsplit(parts._replace(scheme="postgresql+asyncpg", query=urlencode(query)))


settings = Settings()
settings.DATA_DIR.mkdir(parents=True, exist_ok=True)
