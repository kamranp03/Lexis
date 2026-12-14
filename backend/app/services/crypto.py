"""Encryption for secrets stored in the app database (connection configs)."""
import logging
from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy.types import String, TypeDecorator

from app.config import settings

logger = logging.getLogger(__name__)

_KEY_FILE = ".secret_key"
_KEYCHAIN_SERVICE = "Lexis"


def _keychain_account() -> str:
    # One entry per data folder, so a dev copy and the installed app never share a key.
    return f"encryption-key:{settings.DATA_DIR.resolve()}"


def _desktop_key() -> str:
    """Desktop: generate the key once and keep it in the OS keychain (or a file)."""
    key_path = settings.DATA_DIR / _KEY_FILE

    if settings.KEY_STORE == "keychain":
        try:
            import keyring  # desktop-only dependency (requirements-desktop.txt)

            account = _keychain_account()
            key = keyring.get_password(_KEYCHAIN_SERVICE, account)
            if not key:
                # Move a key from an older file-based install, else make a new one.
                key = key_path.read_text().strip() if key_path.exists() else Fernet.generate_key().decode()
                keyring.set_password(_KEYCHAIN_SERVICE, account, key)
                if keyring.get_password(_KEYCHAIN_SERVICE, account) == key and key_path.exists():
                    key_path.unlink()
            return key
        except Exception as e:  # no keychain available (e.g. Linux without a secret service)
            if not key_path.exists() and (settings.DATA_DIR / "dbpro.db").exists():
                # The key of existing data is in the keychain; a new key would make it unreadable.
                raise RuntimeError(f"Can't read the Lexis encryption key from the OS keychain: {e}") from e
            logger.warning("OS keychain unavailable (%s); storing the key in %s", e, key_path)

    if not key_path.exists():
        key_path.write_text(Fernet.generate_key().decode())
    return key_path.read_text().strip()


@lru_cache
def _fernet() -> Fernet:
    key = settings.ENCRYPTION_KEY
    if not key:
        if settings.APP_MODE == "web":
            raise RuntimeError("ENCRYPTION_KEY must be set when APP_MODE=web")
        key = _desktop_key()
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
