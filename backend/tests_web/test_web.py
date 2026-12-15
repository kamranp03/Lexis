import pytest

from app.ai.providers import LLMResponse
from app.config import settings
from app.services.crypto import decrypt

PUBLIC = {"host": "8.8.8.8", "port": 5432, "username": "u", "password": "secret-pw", "database": "d"}


def _conn(client, headers, config=PUBLIC, name="db"):
    return client.post("/api/connections", headers=headers,
                       json={"name": name, "db_type": "postgresql", "config": config})


# --- auth --------------------------------------------------------------------
def test_status_reports_web_mode(client):
    assert client.get("/api/status").json()["app_mode"] == "web"


def test_register_login_me(client):
    r = client.post("/api/auth/register", json={"email": "  Alice@Example.com ", "password": "password123"})
    assert r.status_code == 200
    assert r.json()["user"]["email"] == "alice@example.com"

    assert client.post("/api/auth/register", json={"email": "alice@example.com", "password": "password123"}).status_code == 409
    assert client.post("/api/auth/login", json={"email": "alice@example.com", "password": "wrong-pass"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "password123"}).status_code == 401

    token = client.post("/api/auth/login", json={"email": "ALICE@example.com", "password": "password123"}).json()["token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).json()
    assert me["email"] == "alice@example.com"


@pytest.mark.parametrize("email,password", [("bad-email", "password123"), ("a@b.co", "short")])
def test_register_validation(client, email, password):
    assert client.post("/api/auth/register", json={"email": email, "password": password}).status_code == 400


@pytest.mark.parametrize("path", ["/api/connections", "/api/history", "/api/ai/settings", "/api/auth/me"])
def test_requires_login(client, path):
    assert client.get(path).status_code == 401
    assert client.get(path, headers={"Authorization": "Bearer not-a-token"}).status_code == 401


def test_login_rate_limited(client):
    codes = [client.post("/api/auth/login", json={"email": "x@example.com", "password": "password123"}).status_code
             for _ in range(12)]
    assert 429 in codes


# --- isolation -----------------------------------------------------------------
def test_users_cannot_see_each_others_data(client, make_user):
    alice, bob = make_user(), make_user()
    conn_id = _conn(client, alice).json()["id"]

    assert client.get("/api/connections", headers=bob).json() == []
    assert client.post(f"/api/connections/{conn_id}/test", headers=bob).status_code == 404
    assert client.put(f"/api/connections/{conn_id}", headers=bob, json={"name": "hacked"}).status_code == 404
    assert client.delete(f"/api/connections/{conn_id}", headers=bob).status_code == 404
    assert client.post("/api/query/execute", headers=bob, json={"connection_id": conn_id, "query": "SELECT 1"}).status_code == 404
    assert client.get(f"/api/schema/{conn_id}/tables", headers=bob).status_code == 404
    assert client.post("/api/ai/optimize", headers=bob, json={"connection_id": conn_id, "query": "SELECT 1"}).json()["error"]

    # still there for Alice
    assert [c["id"] for c in client.get("/api/connections", headers=alice).json()] == [conn_id]


def test_ai_settings_are_per_user(client, make_user):
    alice, bob = make_user(), make_user()
    client.put("/api/ai/settings", headers=alice,
               json={"mode": "own_key", "own_key_provider": "openai", "api_key": "sk-alice-1234"})
    assert client.get("/api/ai/settings", headers=bob).json()["saved_keys"]["openai"] is None
    assert client.get("/api/ai/settings", headers=alice).json()["saved_keys"]["openai"] == "…1234"


# --- private hosts blocked (SSRF) ----------------------------------------------
@pytest.mark.parametrize("config", [
    {"host": "localhost"},
    {"host": "127.0.0.1"},
    {"host": "10.0.0.5"},
    {"host": "192.168.1.10"},
    {"host": "169.254.169.254"},   # cloud metadata endpoint
    {"host": "::1"},
    {},                             # empty host defaults to localhost
    {"uri": "postgresql://u:p@127.0.0.1:5432/db"},
    {"uri": "mongodb://u:p@8.8.8.8:27017,10.0.0.1:27017/db"},  # one private host in a list
])
def test_private_hosts_blocked(client, make_user, config):
    r = _conn(client, make_user(), config=config)
    assert r.status_code == 400
    assert "desktop app" in r.json()["detail"]


def test_public_host_allowed(client, make_user):
    assert _conn(client, make_user()).status_code == 200


def test_update_cannot_switch_to_private_host(client, make_user):
    h = make_user()
    conn_id = _conn(client, h).json()["id"]
    r = client.put(f"/api/connections/{conn_id}", headers=h, json={"config": {"host": "127.0.0.1"}})
    assert r.status_code == 400


def test_local_ai_not_available_on_web(client, make_user):
    r = client.put("/api/ai/settings", headers=make_user(), json={"mode": "local"})
    assert r.status_code == 400


# --- saved passwords never leave the server --------------------------------------
def test_password_masked_and_kept_on_edit(client, make_user):
    h = make_user()
    uri = "postgresql://bob:uri-secret@8.8.8.8:5432/db"
    created = _conn(client, h, config={"uri": uri}).json()
    assert created["config"]["uri"] == "postgresql://bob:****@8.8.8.8:5432/db"
    assert created["has_password"] is True

    # Edit name + send the masked URI back unchanged → real password is kept
    client.put(f"/api/connections/{created['id']}", headers=h,
               json={"name": "renamed", "config": {"uri": created["config"]["uri"]}})

    from sqlalchemy import create_engine, text
    engine = create_engine(settings.database_url.replace("+aiosqlite", "").replace("+asyncpg", "+psycopg2"))
    with engine.connect() as c:
        raw = c.execute(text("SELECT config FROM connections WHERE id = :i"), {"i": created["id"]}).scalar()
    assert "uri-secret" in decrypt(raw)
    assert "uri-secret" not in raw


def test_form_password_kept_when_left_empty(client, make_user):
    h = make_user()
    created = _conn(client, h).json()
    r = client.put(f"/api/connections/{created['id']}", headers=h,
                   json={"config": {**PUBLIC, "password": ""}}).json()
    assert r["has_password"] is True


# --- Cloud AI daily limit ------------------------------------------------------
def test_cloud_ai_daily_limit(client, make_user, monkeypatch):
    monkeypatch.setattr(settings, "GROQ_API_KEY", "server-key")
    monkeypatch.setattr(settings, "CLOUD_AI_DAILY_LIMIT", 2)

    class Fake:
        def invoke(self, messages):
            return LLMResponse(content="OK")
    monkeypatch.setattr("app.ai.nodes.build_llm", lambda cfg, temperature=0.6: Fake())
    monkeypatch.setattr("app.routers.ai.get_schema_context", lambda db_type, config: "TABLE t:")

    h, other = make_user(), make_user()
    conn_id = _conn(client, h).json()["id"]
    call = lambda: client.post("/api/ai/optimize", headers=h, json={"connection_id": conn_id, "query": "SELECT 1"}).json()  # noqa: E731

    assert call()["optimization"] == "OK"
    assert call()["optimization"] == "OK"
    third = call()
    assert third["optimization"] is None
    assert "2 free Lexis Cloud AI requests" in third["error"]
    assert "Private Local AI" not in third["error"]  # web has no local option

    s = client.get("/api/ai/settings", headers=h).json()
    assert s["cloud_usage"] == {"used": 2, "limit": 2}
    assert client.get("/api/ai/settings", headers=other).json()["cloud_usage"]["used"] == 0


# --- Cloud AI for the desktop app -------------------------------------------
@pytest.fixture
def cloud(monkeypatch):
    monkeypatch.setattr(settings, "GROQ_API_KEY", "server-key")
    monkeypatch.setattr(settings, "CLOUD_AI_DAILY_LIMIT", 2)

    class Fake:
        def invoke(self, messages):
            return LLMResponse(content="reply:" + messages[-1]["content"])
    monkeypatch.setattr("app.routers.cloud_ai.build_llm", lambda cfg, temperature=0.6: Fake())


def test_desktop_cloud_ai_flow(client, make_user, cloud):
    h, other = make_user(), make_user()
    start = client.post("/api/cloud-ai/start", headers=h).json()
    assert start["used"] == 1 and start["limit"] == 2
    ticket = start["ticket"]

    chat = lambda headers, t: client.post("/api/cloud-ai/chat", headers=headers, json={  # noqa: E731
        "ticket": t, "messages": [{"role": "user", "content": "hi"}]})
    # Several model calls per question, one count
    assert chat(h, ticket).json() == {"content": "reply:hi"}
    assert chat(h, ticket).status_code == 200
    assert client.get("/api/cloud-ai/usage", headers=h).json() == {"used": 1, "limit": 2}

    assert chat(other, ticket).status_code == 401           # someone else's ticket
    login_token = h["Authorization"].split()[1]
    assert chat(h, login_token).status_code == 401          # a login token is not a ticket
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {ticket}"}).status_code == 401  # nor the reverse

    assert client.post("/api/cloud-ai/start", headers=h).status_code == 200
    third = client.post("/api/cloud-ai/start", headers=h)
    assert third.status_code == 400 and "2 free Lexis Cloud AI requests" in third.json()["detail"]


def test_desktop_cloud_ai_requires_login(client):
    assert client.post("/api/cloud-ai/start").status_code == 401


# --- release hardening ------------------------------------------------------
def test_security_headers_and_no_docs(client):
    r = client.get("/api/health")
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert r.headers["cache-control"] == "no-store"
    assert "max-age" in r.headers["strict-transport-security"]
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(path).status_code == 404


def test_oversized_ai_input_rejected(client, make_user):
    h = make_user()
    r = client.post("/api/ai/nl-to-query", headers=h, json={"connection_id": 1, "prompt": "x" * 5000})
    assert r.status_code == 422


def test_clear_history_only_own(client, make_user):
    from app.database import async_session
    from app.services.history_service import add_history
    import asyncio

    h, other = make_user(), make_user()
    ids = [client.get("/api/auth/me", headers=x).json()["id"] for x in (h, other)]
    conns = [_conn(client, x).json()["id"] for x in (h, other)]

    async def seed():
        async with async_session() as db:
            for uid, cid in zip(ids, conns):
                await add_history(db, uid, cid, "SELECT 1", "raw", "success")
    asyncio.run(seed())

    assert client.delete("/api/history", headers=h).json() == {"deleted": 1}
    assert client.get("/api/history", headers=h).json() == []
    assert len(client.get("/api/history", headers=other).json()) == 1


def test_change_password(client):
    r = client.post("/api/auth/register", json={"email": "pw-change@example.com", "password": "password123"})
    h = {"Authorization": f"Bearer {r.json()['token']}"}
    wrong = client.post("/api/auth/password", headers=h, json={"current_password": "nope-nope", "new_password": "newpassword1"})
    assert wrong.status_code == 400
    short = client.post("/api/auth/password", headers=h, json={"current_password": "password123", "new_password": "short"})
    assert short.status_code == 400
    ok = client.post("/api/auth/password", headers=h, json={"current_password": "password123", "new_password": "newpassword1"})
    assert ok.status_code == 200
    assert client.post("/api/auth/login", json={"email": "pw-change@example.com", "password": "password123"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "pw-change@example.com", "password": "newpassword1"}).status_code == 200


def test_delete_account_removes_everything(client):
    r = client.post("/api/auth/register", json={"email": "gone@example.com", "password": "password123"})
    h = {"Authorization": f"Bearer {r.json()['token']}"}
    assert _conn(client, h).status_code == 200
    assert client.request("DELETE", "/api/auth/account", headers=h, json={"password": "wrong-pass"}).status_code == 400
    assert client.request("DELETE", "/api/auth/account", headers=h, json={"password": "password123"}).status_code == 200
    assert client.get("/api/auth/me", headers=h).status_code == 401
    assert client.post("/api/auth/login", json={"email": "gone@example.com", "password": "password123"}).status_code == 401
    # The email can be used again
    assert client.post("/api/auth/register", json={"email": "gone@example.com", "password": "password123"}).status_code == 200


def test_assistant_sends_no_database_info(client, make_user, monkeypatch):
    monkeypatch.setattr(settings, "GROQ_API_KEY", "server-key")
    monkeypatch.setattr(settings, "CLOUD_AI_DAILY_LIMIT", 5)
    seen = {}

    class Fake:
        def invoke(self, messages):
            seen["messages"] = messages
            return LLMResponse(content="Click **Add database**.")
    monkeypatch.setattr("app.routers.assistant.build_llm", lambda cfg, temperature=0.6: Fake())

    h = make_user()
    _conn(client, h, name="secret-prod-db")
    r = client.post("/api/assistant/ask", headers=h, json={"messages": [
        {"role": "assistant", "content": "Hi, how can I help?"},
        {"role": "user", "content": "How do I connect a database?"},
    ]}).json()
    assert r == {"answer": "Click **Add database**.", "error": None}
    msgs = seen["messages"]
    assert msgs[0]["role"] == "system" and msgs[1]["role"] == "user"  # leading assistant turn dropped
    assert "secret-prod-db" not in str(msgs) and "8.8.8.8" not in str(msgs)
    assert client.get("/api/ai/settings", headers=h).json()["cloud_usage"]["used"] == 1


def test_assistant_reports_ai_not_set_up(client, make_user):
    r = client.post("/api/assistant/ask", headers=make_user(), json={"messages": [{"role": "user", "content": "hi"}]}).json()
    assert r["answer"] is None and "not available on this server" in r["error"]
