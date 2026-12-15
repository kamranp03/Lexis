import asyncio

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.database import get_db
from app.services.auth import CurrentUser, get_current_user
from app.services.ownership import get_owned_connection
from app.models.connection import ConnectionORM, ConnectionConfig
from app.models.query import QueryRequest, QueryResult
from app.services.query_executor import execute_query
from app.services.query_guard import check_dangerous
from app.services.history_service import add_history
from app.services.rate_limit import limiter

router = APIRouter(prefix="/api/query", tags=["query"])


@router.post("/execute", response_model=QueryResult)
@limiter.limit("120/minute")
async def run_query(
    request: Request, data: QueryRequest, db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user),
):
    conn = await get_owned_connection(db, data.connection_id, user)

    config = ConnectionConfig.model_validate_json(conn.config)

    if not data.confirm_dangerous:
        warning = check_dangerous(conn.db_type, data.query)
        if warning:
            return QueryResult(error=warning, requires_confirmation=True, db_type=conn.db_type)

    # Execute (in thread to avoid blocking the asyncio event loop)
    query_result = await asyncio.to_thread(execute_query, conn.db_type, config, data.query)

    # Update last_used
    conn.last_used = func.now()
    await db.commit()

    # Save to history
    await add_history(
        db=db,
        user_id=user.id,
        connection_id=conn.id,
        query_text=data.query,
        query_type="raw",
        status="success" if not query_result.error else "error",
        error_message=query_result.error,
        execution_ms=query_result.execution_ms,
        row_count=query_result.row_count,
    )

    return query_result
