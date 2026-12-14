"""Real-database smoke tests. Skipped unless TEST_PG_URI / TEST_MONGO_URI are set (see conftest)."""
import json
import os

import pytest

PG = os.getenv("TEST_PG_URI")
MONGO = os.getenv("TEST_MONGO_URI")


def _connect(client, db_type, uri):
    r = client.post("/api/connections", json={"name": f"it-{db_type}", "db_type": db_type, "config": {"uri": uri}})
    conn_id = r.json()["id"]
    assert client.post(f"/api/connections/{conn_id}/test").json()["success"]
    return conn_id


@pytest.mark.skipif(not PG, reason="TEST_PG_URI not set")
def test_postgres_query(client):
    conn_id = _connect(client, "postgresql", PG)
    r = client.post("/api/query/execute", json={"connection_id": conn_id, "query": "SELECT 1 AS one"}).json()
    assert r["error"] is None
    assert r["rows"] == [{"one": 1}]


@pytest.mark.skipif(not MONGO, reason="TEST_MONGO_URI not set")
def test_mongo_query(client):
    conn_id = _connect(client, "mongodb", MONGO)
    q = json.dumps({"collection": "lexis_smoke", "method": "countDocuments", "filter": {}})
    r = client.post("/api/query/execute", json={"connection_id": conn_id, "query": q}).json()
    assert r["error"] is None


@pytest.mark.skipif(not (PG and os.getenv("GROQ_API_KEY")), reason="needs TEST_PG_URI and GROQ_API_KEY")
def test_ai_generates_query(client):
    conn_id = _connect(client, "postgresql", PG)
    r = client.post("/api/ai/nl-to-query", json={
        "connection_id": conn_id, "prompt": "list all tables", "generate_only": True,
    }).json()
    assert r.get("error") is None
    assert r.get("generated_query")
