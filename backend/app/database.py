from sqlalchemy import inspect, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.config import settings

_is_sqlite = settings.database_url.startswith("sqlite")

engine = create_async_engine(
    settings.database_url,
    echo=False,
    # Hosted Postgres (Neon) closes idle connections; check before use.
    **({} if _is_sqlite else {"pool_pre_ping": True, "pool_recycle": 300}),
)
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with async_session() as session:
        yield session


async def init_db():
    # Import every model so create_all knows about all tables.
    from app.models import ai_settings, connection, history, user  # noqa: F401

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.run_sync(_add_missing_user_columns)
        await _encrypt_legacy_connection_configs(conn)
        if not settings.is_web:
            await _assign_orphans_to_local_user(conn)


# ---------------------------------------------------------------------------
# Small additive migrations for databases created before a column existed.
# (create_all only creates missing tables, never missing columns.)
# Switch to Alembic once a change is not purely additive.
# ---------------------------------------------------------------------------
_USER_ID_TABLES = ("connections", "query_history", "ai_settings")


def _add_missing_user_columns(sync_conn):
    insp = inspect(sync_conn)
    for table in _USER_ID_TABLES:
        cols = {c["name"] for c in insp.get_columns(table)}
        if "user_id" not in cols:
            sync_conn.execute(text(f"ALTER TABLE {table} ADD COLUMN user_id INTEGER REFERENCES users(id)"))
    sync_conn.execute(text(
        "CREATE UNIQUE INDEX IF NOT EXISTS ux_ai_settings_user ON ai_settings (user_id)"
    ))


async def _assign_orphans_to_local_user(conn):
    """Desktop: data saved before accounts existed belongs to the built-in local user."""
    from app.models.user import LOCAL_USER_EMAIL

    user_id = (await conn.execute(
        text("SELECT id FROM users WHERE email = :e"), {"e": LOCAL_USER_EMAIL}
    )).scalar()
    if user_id is None:
        await conn.execute(
            text("INSERT INTO users (email, password_hash, created_at) VALUES (:e, '!', CURRENT_TIMESTAMP)"),
            {"e": LOCAL_USER_EMAIL},
        )
        user_id = (await conn.execute(
            text("SELECT id FROM users WHERE email = :e"), {"e": LOCAL_USER_EMAIL}
        )).scalar()
    for table in _USER_ID_TABLES:
        await conn.execute(text(f"UPDATE {table} SET user_id = :u WHERE user_id IS NULL"), {"u": user_id})


async def _encrypt_legacy_connection_configs(conn):
    """One-time upgrade: encrypt configs saved as plain JSON before encryption existed."""
    from app.services.crypto import encrypt, is_plaintext_json

    rows = (await conn.execute(text("SELECT id, config FROM connections"))).all()
    for row_id, config in rows:
        if config and is_plaintext_json(config):
            await conn.execute(
                text("UPDATE connections SET config = :c WHERE id = :id"),
                {"c": encrypt(config), "id": row_id},
            )
