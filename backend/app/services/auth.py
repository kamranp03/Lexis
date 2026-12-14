"""Passwords, login tokens and the current-user dependency."""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models.user import LOCAL_USER_EMAIL, UserORM

_ALGO = "HS256"
# Compared against when the email doesn't exist, so a wrong email takes as long as a wrong password.
_DUMMY_HASH = bcrypt.hashpw(b"not-a-real-password", bcrypt.gensalt()).decode()


@dataclass(frozen=True)
class CurrentUser:
    id: int
    email: str


# --- passwords -------------------------------------------------------------
def validate_password(password: str) -> None:
    if len(password) < 8:
        raise HTTPException(400, "Password must be at least 8 characters.")
    if len(password.encode()) > 72:  # bcrypt limit
        raise HTTPException(400, "Password must be at most 72 bytes.")


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str | None) -> bool:
    try:
        matches = bcrypt.checkpw(password.encode(), (password_hash or _DUMMY_HASH).encode())
    except ValueError:  # unusable hash (e.g. local desktop user) or >72 bytes
        return False
    return matches and password_hash is not None


# --- tokens ----------------------------------------------------------------
def create_token(user_id: int) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": str(user_id), "iat": now, "exp": now + timedelta(days=settings.JWT_EXPIRE_DAYS)}
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=_ALGO)


def _user_id_from_token(token: str) -> int:
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[_ALGO])
        if "typ" in payload:  # a short-lived ticket (e.g. Cloud AI), not a login token
            raise ValueError("not a login token")
        return int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(401, "Session expired. Please log in again.")


def create_ticket(user_id: int, typ: str, minutes: int) -> str:
    """Short-lived signed ticket for one purpose; never accepted as a login token."""
    now = datetime.now(timezone.utc)
    payload = {"sub": str(user_id), "typ": typ, "iat": now, "exp": now + timedelta(minutes=minutes)}
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=_ALGO)


def check_ticket(ticket: str, user_id: int, typ: str) -> None:
    try:
        payload = jwt.decode(ticket, settings.JWT_SECRET, algorithms=[_ALGO])
        ok = payload.get("typ") == typ and int(payload["sub"]) == user_id
    except (jwt.PyJWTError, KeyError, ValueError):
        ok = False
    if not ok:
        raise HTTPException(401, "Cloud AI ticket expired. Ask your question again.")


# --- dependency ------------------------------------------------------------
_local_user: CurrentUser | None = None


async def get_current_user(request: Request, db: AsyncSession = Depends(get_db)) -> CurrentUser:
    """Desktop: the built-in local user (no login). Web: user from the Bearer token."""
    global _local_user
    if not settings.is_web:
        if _local_user is None:
            row = (await db.execute(select(UserORM).where(UserORM.email == LOCAL_USER_EMAIL))).scalar_one()
            _local_user = CurrentUser(id=row.id, email=row.email)
        return _local_user

    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        raise HTTPException(401, "Please log in.")
    user = await db.get(UserORM, _user_id_from_token(header.removeprefix("Bearer ").strip()))
    if user is None:
        raise HTTPException(401, "Account not found. Please log in again.")
    return CurrentUser(id=user.id, email=user.email)
