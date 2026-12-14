import re

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db
from app.models.user import UserORM
from app.services.auth import (
    CurrentUser, create_token, get_current_user, hash_password, validate_password, verify_password,
)
from app.services.rate_limit import limiter

router = APIRouter(prefix="/api/auth", tags=["auth"])

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class Credentials(BaseModel):
    email: str
    password: str


def _require_web():
    if not settings.is_web:
        raise HTTPException(400, "Accounts are only used in the web version.")


def _normalize_email(email: str) -> str:
    email = email.strip().lower()
    if not _EMAIL.match(email) or len(email) > 254:
        raise HTTPException(400, "Enter a valid email address.")
    return email


def _session(user: UserORM) -> dict:
    return {"token": create_token(user.id), "user": {"id": user.id, "email": user.email}}


@router.post("/register")
@limiter.limit("5/minute")
async def register(request: Request, data: Credentials, db: AsyncSession = Depends(get_db)):
    _require_web()
    email = _normalize_email(data.email)
    validate_password(data.password)
    user = UserORM(email=email, password_hash=hash_password(data.password))
    db.add(user)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, "An account with this email already exists. Log in instead.")
    await db.refresh(user)
    return _session(user)


@router.post("/login")
@limiter.limit("10/minute")
async def login(request: Request, data: Credentials, db: AsyncSession = Depends(get_db)):
    _require_web()
    email = data.email.strip().lower()
    user = (await db.execute(select(UserORM).where(UserORM.email == email))).scalar_one_or_none()
    if not verify_password(data.password, user.password_hash if user else None):
        raise HTTPException(401, "Wrong email or password.")
    return _session(user)


@router.get("/me")
async def me(user: CurrentUser = Depends(get_current_user)):
    return {"id": user.id, "email": user.email}
