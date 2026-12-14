"""Load rows only if they belong to the current user. 404 (not 403) so ids of others aren't revealed."""
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.connection import ConnectionORM
from app.services.auth import CurrentUser


async def get_owned_connection(db: AsyncSession, conn_id: int, user: CurrentUser) -> ConnectionORM:
    conn = (await db.execute(
        select(ConnectionORM).where(ConnectionORM.id == conn_id, ConnectionORM.user_id == user.id)
    )).scalar_one_or_none()
    if conn is None:
        raise HTTPException(404, "Connection not found")
    return conn
