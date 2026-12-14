import asyncio
from urllib.parse import urlsplit, urlunsplit

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.connection import (
    ConnectionORM, ConnectionCreate, ConnectionUpdate,
    ConnectionResponse, ConnectionConfig,
)
from app.services.auth import CurrentUser, get_current_user
from app.services.db_manager import detect_available_drivers, test_connection
from app.services.host_guard import HostNotAllowed, check_connection_allowed
from app.services.ownership import get_owned_connection

router = APIRouter(prefix="/api/connections", tags=["connections"])

DB_TYPES = ("postgresql", "mysql", "mongodb", "oracle")
MASK = "****"


@router.get("/drivers")
async def get_drivers():
    """Check which database drivers are available on the system."""
    return detect_available_drivers()


@router.get("", response_model=list[ConnectionResponse])
async def list_connections(db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user)):
    result = await db.execute(
        select(ConnectionORM).where(ConnectionORM.user_id == user.id).order_by(ConnectionORM.created_at.desc())
    )
    return [_orm_to_response(c) for c in result.scalars().all()]


@router.post("", response_model=ConnectionResponse)
async def create_connection(
    data: ConnectionCreate, db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user),
):
    if data.db_type not in DB_TYPES:
        raise HTTPException(400, "db_type must be postgresql, mysql, mongodb, or oracle")
    await _check_host(data.db_type, data.config)

    conn = ConnectionORM(user_id=user.id, name=data.name, db_type=data.db_type, config=data.config.model_dump_json())
    db.add(conn)
    await db.commit()
    await db.refresh(conn)
    return _orm_to_response(conn)


@router.put("/{conn_id}", response_model=ConnectionResponse)
async def update_connection(
    conn_id: int, data: ConnectionUpdate,
    db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user),
):
    conn = await get_owned_connection(db, conn_id, user)

    if data.db_type is not None:
        if data.db_type not in DB_TYPES:
            raise HTTPException(400, "db_type must be postgresql, mysql, mongodb, or oracle")
        conn.db_type = data.db_type
    if data.name is not None:
        conn.name = data.name
    if data.config is not None:
        merged = _keep_saved_secrets(data.config, ConnectionConfig.model_validate_json(conn.config))
        await _check_host(conn.db_type, merged)
        conn.config = merged.model_dump_json()

    await db.commit()
    await db.refresh(conn)
    return _orm_to_response(conn)


@router.delete("/{conn_id}")
async def delete_connection(
    conn_id: int, db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user),
):
    conn = await get_owned_connection(db, conn_id, user)
    await db.delete(conn)
    await db.commit()
    return {"ok": True}


@router.post("/{conn_id}/test")
async def test_conn(conn_id: int, db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user)):
    conn = await get_owned_connection(db, conn_id, user)
    config = ConnectionConfig.model_validate_json(conn.config)
    success, message = await asyncio.to_thread(test_connection, conn.db_type, config)
    return {"success": success, "message": message}


# ---------------------------------------------------------------------------
async def _check_host(db_type: str, config: ConnectionConfig) -> None:
    try:
        await asyncio.to_thread(check_connection_allowed, db_type, config)  # DNS lookups block
    except HostNotAllowed as e:
        raise HTTPException(400, str(e))


def _mask_uri(uri: str | None) -> str | None:
    if not uri:
        return uri
    parts = urlsplit(uri)
    if parts.password is None:
        return uri
    userinfo, host = parts.netloc.rsplit("@", 1)
    user = userinfo.split(":", 1)[0]
    return urlunsplit(parts._replace(netloc=f"{user}:{MASK}@{host}"))


def _keep_saved_secrets(new: ConnectionConfig, old: ConnectionConfig) -> ConnectionConfig:
    """The API never sends saved passwords to the browser, so an edit arrives without them:
    empty password / masked URI password means 'keep the saved one'."""
    new = new.model_copy()
    if not new.password and old.password:
        new.password = old.password
    if new.uri and old.uri and f":{MASK}@" in new.uri:
        old_pw = urlsplit(old.uri).password or ""
        new.uri = new.uri.replace(f":{MASK}@", f":{old_pw}@", 1)
    return new


def _orm_to_response(conn: ConnectionORM) -> ConnectionResponse:
    config = ConnectionConfig.model_validate_json(conn.config)
    has_password = bool(config.password) or bool(config.uri and urlsplit(config.uri).password)
    safe = config.model_copy(update={"password": None, "uri": _mask_uri(config.uri)})
    return ConnectionResponse(
        id=conn.id,
        name=conn.name,
        db_type=conn.db_type,
        config=safe,
        has_password=has_password,
        created_at=conn.created_at,
        last_used=conn.last_used,
    )
