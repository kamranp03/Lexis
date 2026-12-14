"""AI settings + provider wiring, with a fake LLM (no network, no keys needed)."""
import sqlite3
from types import SimpleNamespace

import pytest

from app.ai import providers
from app.ai.providers import LLMConfig, LLMResponse

KEY = "sk-ant-test-1234abcd"


class FakeLLM:
    calls: list = []

    def __init__(self, cfg):
        self.cfg = cfg

    def invoke(self, messages):
        FakeLLM.calls.append((self.cfg, messages))
        return LLMResponse(content="OK")


@pytest.fixture
def fake_llm(monkeypatch):
    FakeLLM.calls = []
    build = lambda cfg, temperature=0.6: FakeLLM(cfg)  # noqa: E731
    monkeypatch.setattr("app.routers.ai_settings.build_llm", build)
    monkeypatch.setattr("app.ai.nodes.build_llm", build)
    return FakeLLM


def test_default_is_cloud(client):
    s = client.get("/api/ai/settings").json()
    assert s["mode"] == "cloud"
    assert set(s["providers"]) == {"groq", "openai", "claude", "ollama"}
    assert s["options"]["local_allowed"] is True


def test_own_key_requires_key(client):
    r = client.put("/api/ai/settings", json={"mode": "own_key", "own_key_provider": "openai"})
    assert r.status_code == 400


def test_own_key_saved_encrypted_and_never_returned(client, db_path):
    r = client.put("/api/ai/settings", json={
        "mode": "own_key", "own_key_provider": "claude", "api_key": KEY, "model": "claude-haiku-5-5",
    })
    assert r.status_code == 200, r.text
    body = r.text
    assert KEY not in body
    assert r.json()["saved_keys"]["claude"] == "…abcd"
    assert r.json()["models"]["claude"] == "claude-haiku-5-5"

    raw = sqlite3.connect(db_path).execute("SELECT api_keys FROM ai_settings").fetchone()[0]
    assert KEY not in raw

    # Switching provider and back keeps the saved key (no re-entry needed)
    client.put("/api/ai/settings", json={"mode": "local"})
    r = client.put("/api/ai/settings", json={"mode": "own_key", "own_key_provider": "claude"})
    assert r.status_code == 200


def test_test_endpoint_uses_unsaved_values(client, fake_llm):
    r = client.post("/api/ai/settings/test", json={
        "mode": "own_key", "own_key_provider": "openai", "api_key": "sk-unsaved", "model": "gpt-4.1-mini",
    }).json()
    assert r["ok"] is True
    cfg = fake_llm.calls[-1][0]
    assert cfg == LLMConfig(provider="openai", model="gpt-4.1-mini", api_key="sk-unsaved")
    # not saved
    assert client.get("/api/ai/settings").json()["saved_keys"]["openai"] is None


def test_cloud_without_server_key_gives_clear_message(client):
    r = client.post("/api/ai/settings/test", json={"mode": "cloud"}).json()
    assert r["ok"] is False
    assert "AI Settings" in r["message"]


def test_ai_endpoint_uses_selected_provider(client, fake_llm):
    client.put("/api/ai/settings", json={"mode": "local", "model": "qwen2.5-coder:3b"})
    conn = client.post("/api/connections", json={
        "name": "ai", "db_type": "postgresql",
        "config": {"host": "127.0.0.1", "port": 1, "username": "u", "password": "p", "database": "d"},
    }).json()
    r = client.post("/api/ai/optimize", json={"connection_id": conn["id"], "query": "SELECT 1"}).json()
    assert r["error"] is None
    assert r["optimization"] == "OK"
    assert fake_llm.calls[-1][0] == LLMConfig(provider="ollama", model="qwen2.5-coder:3b")


def test_delete_key_falls_back_to_cloud(client):
    client.put("/api/ai/settings", json={"mode": "own_key", "own_key_provider": "groq", "api_key": "gsk_x1234"})
    s = client.delete("/api/ai/settings/keys/groq").json()
    assert s["saved_keys"]["groq"] is None
    assert s["mode"] == "cloud"


def test_claude_adapter_request_shape(monkeypatch):
    """System messages go to `system`, no temperature, refusal fallback on, text joined."""
    captured = {}

    def create(**kwargs):
        captured.update(kwargs)
        return SimpleNamespace(stop_reason="end_turn",
                               content=[SimpleNamespace(type="text", text="SELECT 1")])

    llm = providers.ClaudeLLM(LLMConfig(provider="claude", model="claude-opus-5-5", api_key="k"))
    monkeypatch.setattr(llm._client.beta.messages, "create", create)
    out = llm.invoke([{"role": "system", "content": "sys"}, {"role": "user", "content": "hi"}])

    assert out.content == "SELECT 1"
    assert captured["system"] == "sys"
    assert captured["messages"] == [{"role": "user", "content": "hi"}]
    assert "temperature" not in captured
    assert captured["fallbacks"] == "default"


def test_ollama_status_when_not_running(client, monkeypatch):
    monkeypatch.setattr(providers.settings, "OLLAMA_URL", "http://127.0.0.1:1")
    monkeypatch.setattr("app.services.system_info.total_ram_gb", lambda: 16.0)
    s = client.get("/api/ai/ollama/status").json()
    assert s["running"] is False
    assert s["recommended_model"] == "qwen2.5-coder:7b"
