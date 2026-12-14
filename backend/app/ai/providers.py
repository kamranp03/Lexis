"""AI provider layer: one small interface over Groq, OpenAI, Claude and Ollama.

Every provider exposes `invoke(messages) -> LLMResponse` where messages are
[{"role": "system"|"user"|"assistant", "content": str}], so the agent nodes
don't care which provider answers.

- Groq, OpenAI and Ollama all speak the OpenAI chat API → one `openai` SDK client.
- Claude uses the official `anthropic` SDK.
"""
from dataclasses import dataclass
from typing import Protocol

import anthropic
import openai

from app.config import settings

# ---------------------------------------------------------------------------
# Catalog: what the settings screen offers. Model is free text in the UI;
# these are suggestions, the first one is the default.
# ---------------------------------------------------------------------------
PROVIDERS: dict[str, dict] = {
    "groq": {
        "label": "Groq",
        "base_url": "https://api.groq.com/openai/v1",
        "models": ["openai/gpt-oss-120b", "llama-3.3-70b-versatile"],
        "key_hint": "gsk_...",
    },
    "openai": {
        "label": "OpenAI",
        "base_url": None,
        "models": ["gpt-4.1-mini", "gpt-4.1"],
        "key_hint": "sk-...",
    },
    "claude": {
        "label": "Claude (Anthropic)",
        "base_url": None,
        "models": ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"],
        "key_hint": "sk-ant-...",
    },
    "ollama": {
        "label": "Ollama (local)",
        "base_url": None,  # from settings.OLLAMA_URL
        "models": ["qwen2.5-coder:7b", "qwen2.5-coder:3b"],
        "key_hint": "",
    },
}
OWN_KEY_PROVIDERS = ("openai", "claude", "groq")


def default_model(provider: str) -> str:
    if provider == "ollama":
        return recommended_ollama_model()
    return PROVIDERS[provider]["models"][0]


def recommended_ollama_model() -> str:
    """7B needs ~5 GB of free memory; on machines under 8 GB use the 3B model."""
    from app.services.system_info import total_ram_gb

    ram = total_ram_gb()
    big, small = PROVIDERS["ollama"]["models"]
    return small if ram is not None and ram < 8 else big


class AIConfigError(Exception):
    """The AI is not set up correctly; message is shown to the user as-is."""


@dataclass(frozen=True)
class LLMConfig:
    provider: str   # groq | openai | claude | ollama
    model: str
    api_key: str = ""
    is_cloud: bool = False  # Lexis Cloud AI (counts against the daily limit)
    ticket: str = ""        # desktop Cloud AI: ticket for this question (ai/lexis_cloud.py)


@dataclass
class LLMResponse:
    content: str


class ChatLLM(Protocol):
    def invoke(self, messages: list[dict]) -> LLMResponse: ...


# ---------------------------------------------------------------------------
# OpenAI-compatible (Groq, OpenAI, Ollama)
# ---------------------------------------------------------------------------
class OpenAICompatLLM:
    def __init__(self, cfg: LLMConfig, temperature: float):
        base_url = (
            f"{settings.OLLAMA_URL.rstrip('/')}/v1" if cfg.provider == "ollama"
            else PROVIDERS[cfg.provider]["base_url"]
        )
        self._client = openai.OpenAI(
            api_key=cfg.api_key or "ollama",  # Ollama ignores the key but the SDK needs one
            base_url=base_url,
            timeout=300 if cfg.provider == "ollama" else 120,  # local models on CPU are slow
        )
        self._model = cfg.model
        self._temperature = temperature

    def invoke(self, messages: list[dict]) -> LLMResponse:
        resp = self._client.chat.completions.create(
            model=self._model, messages=messages, temperature=self._temperature,
        )
        return LLMResponse(content=resp.choices[0].message.content or "")


# ---------------------------------------------------------------------------
# Claude (official anthropic SDK)
# ---------------------------------------------------------------------------
# Current Claude models reject sampling params (temperature), so none is sent.
# Server-side refusal fallback is enabled for models that support it.
_CLAUDE_FALLBACK_MODELS = {"claude-opus-5-5", "claude-sonnet-5-5"}
_CLAUDE_EFFORT_MODELS = {"claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"}


class ClaudeLLM:
    def __init__(self, cfg: LLMConfig):
        self._client = anthropic.Anthropic(api_key=cfg.api_key, timeout=120)
        self._model = cfg.model

    def invoke(self, messages: list[dict]) -> LLMResponse:
        system = "\n\n".join(m["content"] for m in messages if m["role"] == "system")
        chat = [m for m in messages if m["role"] != "system"]

        kwargs: dict = {}
        if self._model in _CLAUDE_FALLBACK_MODELS:
            kwargs["betas"] = ["server-side-fallback-2026-07-01"]
            kwargs["fallbacks"] = "default"
        if self._model in _CLAUDE_EFFORT_MODELS:
            kwargs["output_config"] = {"effort": "medium"}  # SQL tasks don't need deep thinking

        resp = self._client.beta.messages.create(
            model=self._model,
            max_tokens=16000,
            system=system or anthropic.NOT_GIVEN,
            messages=chat,
            **kwargs,
        )
        if resp.stop_reason == "refusal":
            raise AIConfigError("Claude declined this request. Try rephrasing it.")
        text = "".join(b.text for b in resp.content if b.type == "text")
        return LLMResponse(content=text)


# ---------------------------------------------------------------------------
def build_llm(cfg: LLMConfig, temperature: float = 0.6) -> ChatLLM:
    if cfg.provider == "lexis_cloud":
        from app.ai.lexis_cloud import LexisCloudLLM
        return LexisCloudLLM(cfg, temperature)
    if cfg.provider == "claude":
        return ClaudeLLM(cfg)
    if cfg.provider in ("groq", "openai", "ollama"):
        return OpenAICompatLLM(cfg, temperature)
    raise AIConfigError(f"Unknown AI provider: {cfg.provider}")


def cloud_config() -> LLMConfig:
    """Lexis Cloud AI on the web server: our Groq key (daily limit: services/usage.py).
    The desktop app uses the web server instead (ai/lexis_cloud.py)."""
    if not settings.GROQ_API_KEY:
        raise AIConfigError(
            "Lexis Cloud AI is not available on this server. "
            "Open AI Settings and choose Private Local AI or add your own API key."
        )
    return LLMConfig(provider="groq", model=default_model("groq"), api_key=settings.GROQ_API_KEY, is_cloud=True)


def friendly_error(e: Exception) -> str:
    """Turn SDK errors into a short message for the user."""
    if isinstance(e, AIConfigError):
        return str(e)
    if isinstance(e, (anthropic.AuthenticationError, openai.AuthenticationError)):
        return "The API key was rejected. Check that it is correct and active."
    if isinstance(e, (anthropic.NotFoundError, openai.NotFoundError)):
        return "Model not found. Check the model name, or pull it first for Ollama."
    if isinstance(e, (anthropic.RateLimitError, openai.RateLimitError)):
        return "Rate limit or quota reached for this API key. Try again later."
    if isinstance(e, (anthropic.APIConnectionError, openai.APIConnectionError)):
        return "Could not reach the AI service. Check your internet connection, or that Ollama is running."
    if isinstance(e, (anthropic.APIStatusError, openai.APIStatusError)):
        return f"AI service error ({e.status_code}): {getattr(e, 'message', e)}"
    return str(e)
