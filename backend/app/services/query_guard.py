"""Detect destructive queries that need explicit user confirmation before running."""
import json
import re
from typing import Optional

# Strings, quoted identifiers and comments are removed before keyword checks,
# so e.g. SELECT 'drop table' is not flagged.
_STRIP = re.compile(
    r"'(?:[^']|'')*'"      # 'string'
    r'|"(?:[^"]|"")*"'     # "identifier"
    r"|`[^`]*`"            # `identifier` (MySQL)
    r"|--[^\n]*"           # -- line comment
    r"|/\*.*?\*/",         # /* block comment */
    re.DOTALL,
)


def check_dangerous(db_type: str, query: str) -> Optional[str]:
    """Return a human-readable warning if the query is destructive, else None."""
    if db_type == "mongodb":
        return _check_mongo(query)
    return _check_sql(query)


def _check_sql(query: str) -> Optional[str]:
    cleaned = _STRIP.sub(" ", query).upper()
    for stmt in cleaned.split(";"):
        words = stmt.split()
        if not words:
            continue
        if re.search(r"\bDROP\b", stmt):
            return "This query contains DROP and will permanently delete database objects."
        if re.search(r"\bTRUNCATE\b", stmt):
            return "This query contains TRUNCATE and will delete all rows in the table."
        for verb in ("DELETE", "UPDATE"):
            if re.search(rf"\b{verb}\b", stmt) and not re.search(r"\bWHERE\b", stmt):
                return f"This {verb} has no WHERE clause and will affect every row in the table."
    return None


def _check_mongo(query: str) -> Optional[str]:
    try:
        cmd = json.loads(query)
    except (json.JSONDecodeError, TypeError):
        return None  # invalid JSON fails later with a normal error
    if not isinstance(cmd, dict):
        return None
    method = cmd.get("method", "find")
    if method in ("deleteMany", "updateMany") and not cmd.get("filter"):
        return f"This {method} has an empty filter and will affect every document in the collection."
    return None
