from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.services.auth import CurrentUser, get_current_user
from app.models.history import HistoryResponse
from app.services.history_service import clear_history, get_history, toggle_favorite, delete_history

router = APIRouter(prefix="/api/history", tags=["history"])


@router.get("", response_model=list[HistoryResponse])
async def list_history(
    connection_id: int | None = None,
    favorites_only: bool = False,
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    user: CurrentUser = Depends(get_current_user),
):
    entries = await get_history(db, user.id, connection_id, favorites_only, limit, offset)
    return entries


@router.post("/{history_id}/favorite", response_model=HistoryResponse)
async def toggle_fav(history_id: int, db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user)):
    entry = await toggle_favorite(db, user.id, history_id)
    if not entry:
        raise HTTPException(404, "History entry not found")
    return entry


@router.delete("/{history_id}")
async def delete_entry(history_id: int, db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user)):
    ok = await delete_history(db, user.id, history_id)
    if not ok:
        raise HTTPException(404, "History entry not found")
    return {"ok": True}


@router.delete("")
async def clear_entries(
    connection_id: int | None = None,
    db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user),
):
    """Delete all of this user's history (or one connection's). Favorites go too."""
    return {"deleted": await clear_history(db, user.id, connection_id)}
