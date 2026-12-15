from pydantic import BaseModel, Field
from typing import Optional, Any


class QueryRequest(BaseModel):
    connection_id: int
    query: str = Field(max_length=100_000)
    confirm_dangerous: bool = False  # user confirmed a destructive query


class QueryResult(BaseModel):
    columns: Optional[list[str]] = None  # For SQL results
    rows: Optional[list[dict[str, Any]]] = None  # For SQL results
    documents: Optional[list[dict[str, Any]]] = None  # For MongoDB results
    row_count: int = 0
    execution_ms: int = 0
    db_type: str = ""
    error: Optional[str] = None
    # Set when the query was NOT run because it is destructive; resend with confirm_dangerous=true
    requires_confirmation: bool = False
