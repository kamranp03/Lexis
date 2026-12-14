"""Desktop-only features: Cloud AI via the web account, local API token, Ollama model by RAM."""
import httpx
import pytest

from app.ai import lexis_cloud
from app.ai.providers import AIConfigError, LLMConfig, LLMResponse, default_model
from app.config import settings


@pytest.fixture
def web(monkeypatch):
    """Fake web backend for Cloud AI."""
    calls = {"login": [], "start": 0}

    async def login(email, password):
        calls["login"].append(email)
        if password != "right-password":
            raise AIConfigError("Wrong email or password.")
        return "web-token"

    async def start(token):
        assert token == "web-token"
        calls["start"] += 1
        return f"ticket-{calls['start']}"

    async def usage(token):
        return {"used": calls["start"], "limit": 50}

    monkeypatch.setattr(lexis_cloud, "login", login)
    monkeypatch.setattr(lexis_cloud, "start", start)
    monkeypatch.setattr(lexis_cloud, "usage", usage)
    return calls


@pytest.fixture
def fake_llm(monkeypatch):
    seen = []

    class Fake:
        def __init__(self, cfg):
            self.cfg = cfg

        def invoke(self, messages):
            seen.append(self.cfg)
            return LLMResponse(content="OK")

    build = lambda cfg, temperature=0.6: Fake(cfg)  # noqa: E731
    monkeypatch.setattr("app.routers.ai_settings.build_llm", build)
    monkeypatch.setattr("app.ai.nodes.build_llm", build)
    monkeypatch.setattr("app.routers.ai.get_schema_context", lambda db_type, config: "TABLE t:")
    return seen


def test_cloud_needs_sign_in_on_desktop(client):
    client.post("/api/ai/cloud/logout")
    s = client.put("/api/ai/settings", json={"mode": "cloud"}).json()
    assert s["cloud_account"] is None
    assert s["options"]["cloud_needs_login"] is True
    r = client.post("/api/ai/settings/test", json={"mode": "cloud"}).json()
    assert r["ok"] is False and "Sign in" in r["message"]


def test_cloud_sign_in_and_use(client, web, fake_llm):
    assert client.post("/api/ai/cloud/login", json={"email": "a@b.com", "password": "nope"}).status_code == 400

    s = client.post("/api/ai/cloud/login", json={"email": " A@B.com ", "password": "right-password"}).json()
    assert s["mode"] == "cloud"
    assert s["cloud_account"] == {"email": "a@b.com"}
    assert "web-token" not in str(s)  # token never returned

    conn = client.post("/api/connections", json={
        "name": "cloud-ai", "db_type": "postgresql",
        "config": {"host": "127.0.0.1", "port": 1, "username": "u", "password": "p", "database": "d"},
    }).json()
    r = client.post("/api/ai/optimize", json={"connection_id": conn["id"], "query": "SELECT 1"}).json()
    assert r["error"] is None
    assert fake_llm[-1] == LLMConfig(
        provider="lexis_cloud", model="lexis-cloud", api_key="web-token", is_cloud=True, ticket="ticket-1",
    )
    assert client.get("/api/ai/settings").json()["cloud_usage"] == {"used": 1, "limit": 50}

    s = client.post("/api/ai/cloud/logout").json()
    assert s["cloud_account"] is None


def test_cloud_llm_maps_web_errors(monkeypatch):
    llm = lexis_cloud.LexisCloudLLM(LLMConfig("lexis_cloud", "lexis-cloud", "tok", True, "tkt"), 0.6)
    for status, body, expected in [
        (401, {"detail": "x"}, "Sign in again"),
        (400, {"detail": "You've used today's 50 free"}, "used today's"),
        (429, {}, "Too many"),
    ]:
        monkeypatch.setattr(lexis_cloud.httpx, "post", lambda *a, **k: httpx.Response(status, json=body))
        with pytest.raises(AIConfigError, match=expected):
            llm.invoke([{"role": "user", "content": "hi"}])

    monkeypatch.setattr(lexis_cloud.httpx, "post", lambda *a, **k: httpx.Response(200, json={"content": "SELECT 1"}))
    assert llm.invoke([{"role": "user", "content": "hi"}]).content == "SELECT 1"


def test_desktop_token_required_when_set(client, monkeypatch):
    monkeypatch.setattr(settings, "DESKTOP_TOKEN", "secret-token")
    assert client.get("/api/status").status_code == 403
    assert client.get("/api/status", headers={"X-Lexis-Token": "wrong"}).status_code == 403
    assert client.get("/api/status", headers={"X-Lexis-Token": "secret-token"}).status_code == 200
    assert client.get("/api/health").status_code == 200  # the app shell polls this before it has a window


def test_ollama_model_follows_ram(monkeypatch):
    monkeypatch.setattr("app.services.system_info.total_ram_gb", lambda: 7.8)
    assert default_model("ollama") == "qwen2.5-coder:3b"
    monkeypatch.setattr("app.services.system_info.total_ram_gb", lambda: 16.0)
    assert default_model("ollama") == "qwen2.5-coder:7b"


def test_open_url_only_known_sites(client, monkeypatch):
    opened = []
    monkeypatch.setattr("app.routers.system.webbrowser.open", opened.append)
    assert client.post("/api/system/open-url", json={"url": "https://ollama.com/download"}).status_code == 200
    for bad in ["http://ollama.com", "https://evil.com", "file:///C:/Windows/system32/calc.exe", "https://ollama.com.evil.com/"]:
        assert client.post("/api/system/open-url", json={"url": bad}).status_code == 400
    assert opened == ["https://ollama.com/download"]


def test_slow_database_does_not_freeze_server(client, monkeypatch):
    """A database that takes long to answer must not block other requests."""
    import asyncio
    import time

    import httpx

    from app.main import app

    monkeypatch.setattr("app.routers.schema._pg_list_tables", lambda config: time.sleep(1.5) or [])
    conn = client.post("/api/connections", json={
        "name": "slow", "db_type": "postgresql",
        "config": {"host": "127.0.0.1", "port": 1, "username": "u", "password": "p", "database": "d"},
    }).json()

    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
            start = time.monotonic()
            slow = asyncio.create_task(c.get(f"/api/schema/{conn['id']}/tables"))
            await asyncio.sleep(0.2)  # let the slow request reach the database call
            assert (await c.get("/api/status")).status_code == 200
            fast = time.monotonic() - start  # blocked loop → ≥ 1.5 s
            assert (await slow).status_code == 200
            return fast

    assert asyncio.run(run()) < 1.0
