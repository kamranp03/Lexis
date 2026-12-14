"""Encryption for secrets stored in the app database (connection configs)."""
from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy.types import String, TypeDecorator

from app.config import settings

_KEY_FILE = ".secret_key"


@lru_cache
def _fernet() -> Fernet:
    key = settings.ENCRYPTION_KEY
    if not key:
        if settings.APP_MODE == "web":
            raise RuntimeError("ENCRYPTION_KEY must be set when APP_MODE=web")
        # Desktop: generate once and keep next to the local DB.
        # TODO(Phase 3.3): move to the OS keychain.
        key_path = settings.DATA_DIR / _KEY_FILE
        if not key_path.exists():
            key_path.write_text(Fernet.generate_key().decode())
        key = key_path.read_text().strip()
    return Fernet(key.encode())


def encrypt(plain: str) -> str:
    return _fernet().encrypt(plain.encode()).decode()


def decrypt(token: str) -> str:
    return _fernet().decrypt(token.encode()).decode()


def is_plaintext_json(value: str) -> bool:
    """Rows saved before encryption was added are raw JSON."""
    return value.lstrip().startswith("{")


class EncryptedString(TypeDecorator):
    """Column type: encrypted at rest, plain str in Python."""

    impl = String
    cache_ok = True

    def process_bind_param(self, value, dialect):
        return None if value is None else encrypt(value)

    def process_result_value(self, value, dialect):
        if value is None or is_plaintext_json(value):
            return value  # legacy row, re-encrypted by migrate_plaintext_configs()
        try:
            return decrypt(value)
        except InvalidToken as e:
            raise RuntimeError(
                "Cannot decrypt saved connection. ENCRYPTION_KEY changed or key file lost."
            ) from e
