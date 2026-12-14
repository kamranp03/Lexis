from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy import text
from sqlalchemy.orm import DeclarativeBase
from app.config import settings

engine = create_async_engine(settings.database_url, echo=False)
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with async_session() as session:
        yield session


async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await _encrypt_legacy_connection_configs(conn)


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
