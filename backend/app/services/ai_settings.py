"""Load/save AI settings and turn them into an LLMConfig."""
import json
from typing import Literal, Optional

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.providers import (
    OWN_KEY_PROVIDERS, AIConfigError, LLMConfig, cloud_config, default_model,
)
from app.config import settings
from app.models.ai_settings import AISettingsORM
from app.services.usage import consume_cloud_request

Mode = Literal["cloud", "local", "own_key"]


class AISettingsUpdate(BaseModel):
    mode: Mode
    own_key_provider: Optional[str] = None
    model: Optional[str] = None     # model for the provider that `mode` uses; empty = default
    api_key: Optional[str] = None   # new key for own_key_provider; empty = keep saved key


async def load(db: AsyncSession, user_id: int) -> AISettingsORM:
    row = (await db.execute(select(AISettingsORM).where(AISettingsORM.user_id == user_id))).scalar_one_or_none()
    if row is None:
        row = AISettingsORM(user_id=user_id, mode="cloud", own_key_provider="openai", models="{}", api_keys="{}")
        db.add(row)
        await db.commit()
    return row


def keys_of(row: AISettingsORM) -> dict[str, str]:
    return json.loads(row.api_keys or "{}")


def models_of(row: AISettingsORM) -> dict[str, str]:
    return json.loads(row.models or "{}")


def _validate(update: AISettingsUpdate) -> None:
    if update.mode == "local" and settings.APP_MODE == "web":
        raise AIConfigError("Private Local AI is only available in the desktop app.")
    if update.mode == "own_key" and update.own_key_provider not in OWN_KEY_PROVIDERS:
        raise AIConfigError("Choose a provider: OpenAI, Claude or Groq.")


def _provider_for(mode: str, own_key_provider: str) -> Optional[str]:
    return {"local": "ollama", "own_key": own_key_provider}.get(mode)


def config_for(row: AISettingsORM, update: Optional[AISettingsUpdate] = None) -> LLMConfig:
    """Build the LLMConfig from saved settings, optionally overlaid with unsaved changes (for Test)."""
    mode = update.mode if update else row.mode
    own = (update.own_key_provider if update and update.own_key_provider else row.own_key_provider)

    if mode == "cloud":
        return cloud_config()

    provider = _provider_for(mode, own)
    models = models_of(row)
    model = (update.model if update and update.model else None) or models.get(provider) or default_model(provider)

    if mode == "local":
        if settings.APP_MODE == "web":
            raise AIConfigError("Private Local AI is only available in the desktop app.")
        return LLMConfig(provider="ollama", model=model)

    key = (update.api_key if update and update.api_key else None) or keys_of(row).get(provider, "")
    if not key:
        raise AIConfigError(f"No API key saved for {provider}. Add it in AI Settings.")
    return LLMConfig(provider=provider, model=model, api_key=key)


async def save(db: AsyncSession, user_id: int, update: AISettingsUpdate) -> AISettingsORM:
    _validate(update)
    row = await load(db, user_id)
    row.mode = update.mode
    if update.own_key_provider in OWN_KEY_PROVIDERS:
        row.own_key_provider = update.own_key_provider

    provider = _provider_for(update.mode, row.own_key_provider)
    if provider:
        models = models_of(row)
        if update.model and update.model.strip():
            models[provider] = update.model.strip()
        else:
            models.pop(provider, None)  # back to default
        row.models = json.dumps(models)

    if update.mode == "own_key":
        keys = keys_of(row)
        if update.api_key and update.api_key.strip():
            keys[row.own_key_provider] = update.api_key.strip()
        if not keys.get(row.own_key_provider):
            raise AIConfigError(f"Enter an API key for {row.own_key_provider}.")
        row.api_keys = json.dumps(keys)

    await db.commit()
    return row


async def remove_key(db: AsyncSession, user_id: int, provider: str) -> AISettingsORM:
    row = await load(db, user_id)
    keys = keys_of(row)
    keys.pop(provider, None)
    row.api_keys = json.dumps(keys)
    if row.mode == "own_key" and row.own_key_provider == provider:
        row.mode = "cloud"
    await db.commit()
    return row


async def current_llm_config(db: AsyncSession, user_id: int) -> LLMConfig:
    """The user's chosen AI. Cloud AI requests are counted against the daily limit here."""
    cfg = config_for(await load(db, user_id))
    if cfg.is_cloud:
        await consume_cloud_request(db, user_id)
    return cfg
