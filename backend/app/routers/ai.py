import asyncio

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional

from app.database import get_db
from app.models.connection import ConnectionORM, ConnectionConfig
from app.ai.agent import agent
from app.ai.tools import get_schema_context
from app.ai.providers import friendly_error
from app.services.ai_settings import current_llm_config
from app.services.query_executor import execute_query
from app.services.query_guard import check_dangerous
from app.services.history_service import add_history
from app.services.auth import CurrentUser, get_current_user
from app.services.ownership import get_owned_connection
from app.services.rate_limit import limiter

router = APIRouter(prefix="/api/ai", tags=["ai"])


# Size caps: requests go to a paid model (and over the network); nothing legitimate is bigger.
MAX_PROMPT = 2_000
MAX_QUERY = 100_000


class NLQueryRequest(BaseModel):
    connection_id: int
    prompt: str = Field(min_length=1, max_length=MAX_PROMPT)
    generate_only: bool = False


class ExplainRequest(BaseModel):
    connection_id: int
    query: str = Field(max_length=MAX_QUERY)
    results: list[dict] = Field(default_factory=list, max_length=50)  # only the first 20 are used


class OptimizeRequest(BaseModel):
    connection_id: int
    query: str = Field(max_length=MAX_QUERY)


class FixRequest(BaseModel):
    connection_id: int
    query: str = Field(max_length=MAX_QUERY)
    error: str = Field(max_length=5_000)


class ExploreRequest(BaseModel):
    connection_id: int
    question: str = Field(min_length=1, max_length=MAX_PROMPT)


class AIResponse(BaseModel):
    intent: Optional[str] = None
    generated_query: Optional[str] = None
    fixed_query: Optional[str] = None
    explanation: Optional[str] = None
    optimization: Optional[str] = None
    executed_result: Optional[dict] = None
    error: Optional[str] = None


async def _get_conn_and_schema(conn_id: int, db: AsyncSession, user: CurrentUser):
    conn = await get_owned_connection(db, conn_id, user)
    llm = await current_llm_config(db, user.id)
    config = ConnectionConfig.model_validate_json(conn.config)
    schema = await asyncio.to_thread(get_schema_context, conn.db_type, config)
    return conn, config, schema, llm


@router.post("/nl-to-query", response_model=AIResponse)
@limiter.limit("30/minute")
async def nl_to_query(
    request: Request, data: NLQueryRequest,
    db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user),
):
    """Convert natural language to a database query and optionally execute it."""
    try:
        conn, config, schema, llm = await _get_conn_and_schema(data.connection_id, db, user)

        state = {
            "user_input": data.prompt,
            "llm": llm,
            "db_type": conn.db_type,
            "schema": schema,
        }
        result = await asyncio.to_thread(agent.invoke, state)

        generated = result.get("generated_query")
        response = AIResponse(
            intent=result.get("intent"),
            generated_query=generated,
        )

        # Auto-execute SELECT/find queries (skip if generate_only)
        if generated and not data.generate_only:
            is_read = _is_read_query(generated, conn.db_type)
            # Never auto-run anything destructive (e.g. "WITH x AS (...) DELETE ...")
            if is_read and not check_dangerous(conn.db_type, generated):
                exec_result = await asyncio.to_thread(execute_query, conn.db_type, config, generated)
                response.executed_result = exec_result.model_dump()

                # Save to history
                await add_history(
                    db=db,
                    user_id=user.id,
                    connection_id=conn.id,
                    query_text=generated,
                    query_type="nlp_generated",
                    nl_prompt=data.prompt,
                    status="success" if not exec_result.error else "error",
                    error_message=exec_result.error,
                    execution_ms=exec_result.execution_ms,
                    row_count=exec_result.row_count,
                )

                # If execution failed, try to auto-fix once
                if exec_result.error:
                    fix_state = {
                        "user_input": data.prompt,
                        "llm": llm,
            "db_type": conn.db_type,
                        "schema": schema,
                        "query": generated,
                        "error": exec_result.error,
                        "intent": "fix",
                    }
                    # Run just the fix node
                    from app.ai.nodes import fix_query
                    fix_result = await asyncio.to_thread(fix_query, fix_state)
                    response.fixed_query = fix_result.get("fixed_query")

        return response

    except Exception as e:
        return AIResponse(error=friendly_error(e))


@router.post("/explain-results", response_model=AIResponse)
@limiter.limit("30/minute")
async def explain_results_endpoint(
    request: Request, data: ExplainRequest,
    db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user),
):
    """Explain query results in plain English."""
    try:
        conn, config, schema, llm = await _get_conn_and_schema(data.connection_id, db, user)
        state = {
            "user_input": "Explain these results",
            "llm": llm,
            "db_type": conn.db_type,
            "schema": schema,
            "query": data.query,
            "results_preview": data.results,
            "intent": "explain",
        }
        from app.ai.nodes import explain_results
        result = await asyncio.to_thread(explain_results, state)
        return AIResponse(explanation=result.get("explanation"))
    except Exception as e:
        return AIResponse(error=friendly_error(e))


@router.post("/optimize", response_model=AIResponse)
@limiter.limit("30/minute")
async def optimize_endpoint(
    request: Request, data: OptimizeRequest,
    db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user),
):
    """Suggest query optimizations."""
    try:
        conn, config, schema, llm = await _get_conn_and_schema(data.connection_id, db, user)
        state = {
            "user_input": "Optimize this query",
            "llm": llm,
            "db_type": conn.db_type,
            "schema": schema,
            "query": data.query,
            "intent": "optimize",
        }
        from app.ai.nodes import optimize_query
        result = await asyncio.to_thread(optimize_query, state)
        return AIResponse(optimization=result.get("optimization"))
    except Exception as e:
        return AIResponse(error=friendly_error(e))


@router.post("/fix-error", response_model=AIResponse)
@limiter.limit("30/minute")
async def fix_error_endpoint(
    request: Request, data: FixRequest,
    db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user),
):
    """Fix a broken query."""
    try:
        conn, config, schema, llm = await _get_conn_and_schema(data.connection_id, db, user)
        state = {
            "user_input": "Fix this query",
            "llm": llm,
            "db_type": conn.db_type,
            "schema": schema,
            "query": data.query,
            "error": data.error,
            "intent": "fix",
        }
        from app.ai.nodes import fix_query
        result = await asyncio.to_thread(fix_query, state)
        return AIResponse(fixed_query=result.get("fixed_query"))
    except Exception as e:
        return AIResponse(error=friendly_error(e))


@router.post("/explore-schema", response_model=AIResponse)
@limiter.limit("30/minute")
async def explore_schema_endpoint(
    request: Request, data: ExploreRequest,
    db: AsyncSession = Depends(get_db), user: CurrentUser = Depends(get_current_user),
):
    """Answer questions about the database schema."""
    try:
        conn, config, schema, llm = await _get_conn_and_schema(data.connection_id, db, user)
        state = {
            "user_input": data.question,
            "llm": llm,
            "db_type": conn.db_type,
            "schema": schema,
            "intent": "explore",
        }
        from app.ai.nodes import explore_schema
        result = await asyncio.to_thread(explore_schema, state)
        return AIResponse(explanation=result.get("explanation"))
    except Exception as e:
        return AIResponse(error=friendly_error(e))


def _is_read_query(query: str, db_type: str) -> bool:
    """Check if a query is read-only (safe to auto-execute)."""
    if db_type == "mongodb":
        import json
        try:
            cmd = json.loads(query)
            return cmd.get("method", "find") in ("find", "aggregate", "countDocuments")
        except json.JSONDecodeError:
            return False
    # SQL
    q = query.strip().upper()
    return q.startswith("SELECT") or q.startswith("WITH") or q.startswith("EXPLAIN")
