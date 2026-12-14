from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(BASE_DIR / ".env", BASE_DIR / ".env.local"),
        extra="ignore",
    )

    APP_NAME: str = "Lexis"

    # "desktop" = single user on their own machine (local DBs allowed)
    # "web"     = hosted, multi-user (cloud DBs only)
    APP_MODE: Literal["desktop", "web"] = "desktop"

    # Comma-separated list of allowed frontend origins
    CORS_ORIGINS: str = "http://localhost:5173"

    # Folder for local app data (SQLite DB, generated key file)
    DATA_DIR: Path = BASE_DIR

    # Empty → SQLite file inside DATA_DIR
    DATABASE_URL: str = ""

    # Fernet key used to encrypt saved connection configs.
    # Required in web mode. In desktop mode it is generated on first run if empty.
    ENCRYPTION_KEY: str = ""

    # Server key used for "Lexis Cloud AI"
    GROQ_API_KEY: str = ""

    # Local Ollama server (desktop mode only)
    OLLAMA_URL: str = "http://localhost:11434"

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def database_url(self) -> str:
        return self.DATABASE_URL or f"sqlite+aiosqlite:///{self.DATA_DIR / 'dbpro.db'}"


settings = Settings()
settings.DATA_DIR.mkdir(parents=True, exist_ok=True)
