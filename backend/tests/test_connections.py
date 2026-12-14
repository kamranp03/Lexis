import sqlite3

from app.services.crypto import decrypt, encrypt

SECRET = "s3cret-pass"


def _create(client, name="test", db_type="postgresql"):
    r = client.post("/api/connections", json={
        "name": name,
        "db_type": db_type,
        "config": {"host": "db.example.com", "port": 5432, "username": "u", "password": SECRET, "database": "d"},
    })
    assert r.status_code == 200, r.text
    return r.json()


def test_password_encrypted_at_rest(client, db_path):
    conn = _create(client)

    raw = sqlite3.connect(db_path).execute(
        "SELECT config FROM connections WHERE id = ?", (conn["id"],)
    ).fetchone()[0]
    assert SECRET not in raw
    assert SECRET in decrypt(raw)

    # API never sends the password back, only that one is saved
    listed = {c["id"]: c for c in client.get("/api/connections").json()}
    assert listed[conn["id"]]["config"]["password"] is None
    assert listed[conn["id"]]["has_password"] is True
    assert SECRET not in client.get("/api/connections").text


def test_legacy_plaintext_row_is_readable_and_migrated(client, db_path):
    import asyncio
    from app.database import init_db

    db = sqlite3.connect(db_path)
    local_user = db.execute("SELECT id FROM users WHERE email = 'local@desktop'").fetchone()[0]
    plain = '{"host":"h","port":5432,"username":"u","password":"legacy-pw","database":"d","uri":null}'
    cur = db.execute(
        "INSERT INTO connections (user_id, name, db_type, config, created_at) "
        "VALUES (?, 'legacy', 'postgresql', ?, CURRENT_TIMESTAMP)", (local_user, plain)
    )
    db.commit()
    row_id = cur.lastrowid

    listed = {c["id"]: c for c in client.get("/api/connections").json()}
    assert listed[row_id]["has_password"] is True

    asyncio.run(init_db())  # startup migration
    raw = db.execute("SELECT config FROM connections WHERE id = ?", (row_id,)).fetchone()[0]
    assert "legacy-pw" not in raw
    assert decrypt(raw) == plain


def test_dangerous_query_needs_confirmation(client):
    # Guard runs before connecting, so no real DB is needed.
    conn = _create(client, name="guard")
    r = client.post("/api/query/execute", json={"connection_id": conn["id"], "query": "DELETE FROM users"})
    body = r.json()
    assert body["requires_confirmation"] is True
    assert "WHERE" in body["error"]


def test_encrypt_roundtrip():
    assert decrypt(encrypt("hello")) == "hello"
