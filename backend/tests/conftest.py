"""Test setup: isolated temp data dir + fresh key, set BEFORE the app is imported.

Integration tests need real databases and are skipped unless these are set:
  TEST_PG_URI     e.g. postgresql://postgres:pass@localhost:5432/postgres
  TEST_MONGO_URI  e.g. mongodb://localhost:27017/test
  GROQ_API_KEY    for the AI test (also needs TEST_PG_URI)
"""
import os
import tempfile

import pytest
from cryptography.fernet import Fernet

_tmp = tempfile.mkdtemp(prefix="lexis-test-")
os.environ["DATA_DIR"] = _tmp
os.environ["DATABASE_URL"] = ""
os.environ["APP_MODE"] = "desktop"
os.environ["ENCRYPTION_KEY"] = Fernet.generate_key().decode()

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def db_path():
    return os.path.join(_tmp, "dbpro.db")
