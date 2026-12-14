"""Web-mode tests (multi-user, login required). Run separately: `pytest tests_web`.

Uses SQLite for speed; set TEST_WEB_DATABASE_URL to a Postgres URL to run against Postgres.
"""
import os
import tempfile

import pytest
from cryptography.fernet import Fernet

_tmp = tempfile.mkdtemp(prefix="lexis-web-test-")
os.environ["APP_MODE"] = "web"
os.environ["DATA_DIR"] = _tmp
os.environ["DATABASE_URL"] = os.getenv("TEST_WEB_DATABASE_URL") or f"sqlite+aiosqlite:///{_tmp}/web.db"
os.environ["ENCRYPTION_KEY"] = Fernet.generate_key().decode()
os.environ["JWT_SECRET"] = "test-secret-" + "x" * 40
os.environ["GROQ_API_KEY"] = ""

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.services.rate_limit import limiter  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture(autouse=True)
def _reset_rate_limits():
    limiter.reset()


_counter = 0


@pytest.fixture
def make_user(client):
    """Register a fresh user; returns auth headers."""
    def _make():
        global _counter
        _counter += 1
        r = client.post("/api/auth/register", json={"email": f"user{_counter}@example.com", "password": "password123"})
        assert r.status_code == 200, r.text
        return {"Authorization": f"Bearer {r.json()['token']}"}
    return _make
