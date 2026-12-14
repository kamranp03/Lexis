import importlib
import json
from typing import Any

from app.models.connection import ConnectionConfig
from app.services.host_guard import check_connection_allowed

# Seconds to wait for a database to answer, so a wrong host fails fast instead of hanging ~2 min.
CONNECT_TIMEOUT = 10


def detect_available_drivers() -> dict[str, bool]:
    """Check which database drivers are installed on the system."""
    drivers = {
        "postgresql": "psycopg2",
        "mongodb": "pymongo",
        "oracle": "oracledb",
        "mysql": "pymysql",
    }
    result = {}
    for db_type, module_name in drivers.items():
        try:
            importlib.import_module(module_name)
            result[db_type] = True
        except ImportError:
            result[db_type] = False
    return result


def build_connection_params(db_type: str, config: ConnectionConfig) -> dict[str, Any]:
    """Build connection parameters from config."""
    if config.uri:
        return {"uri": config.uri}

    if db_type == "postgresql":
        return {
            "host": config.host or "localhost",
            "port": config.port or 5432,
            "user": config.username or "postgres",
            "password": config.password or "",
            "dbname": config.database or "postgres",
        }
    elif db_type == "mysql":
        return {
            "host": config.host or "localhost",
            "port": config.port or 3306,
            "user": config.username or "root",
            "password": config.password or "",
            "database": config.database or "",
        }
    elif db_type == "mongodb":
        host = config.host or "localhost"
        port = config.port or 27017
        if config.username and config.password:
            return {"uri": f"mongodb://{config.username}:{config.password}@{host}:{port}/{config.database or 'admin'}"}
        return {"uri": f"mongodb://{host}:{port}/{config.database or 'admin'}"}
    elif db_type == "oracle":
        return {
            "user": config.username or "",
            "password": config.password or "",
            "dsn": f"{config.host or 'localhost'}:{config.port or 1521}/{config.database or 'ORCL'}",
        }
    raise ValueError(f"Unsupported database type: {db_type}")


def test_connection(db_type: str, config: ConnectionConfig) -> tuple[bool, str]:
    """Test a database connection. Returns (success, message)."""
    try:
        check_connection_allowed(db_type, config)
        params = build_connection_params(db_type, config)

        if db_type == "postgresql":
            import psycopg2
            if "uri" in params:
                conn = psycopg2.connect(params["uri"], connect_timeout=CONNECT_TIMEOUT)
            else:
                conn = psycopg2.connect(**params, connect_timeout=CONNECT_TIMEOUT)
            conn.close()
            return True, "Connection successful"

        elif db_type == "mysql":
            import pymysql
            if "uri" in params:
                conn = pymysql.connect(**_parse_mysql_uri(params["uri"]), connect_timeout=CONNECT_TIMEOUT)
            else:
                conn = pymysql.connect(**params, connect_timeout=CONNECT_TIMEOUT)
            conn.close()
            return True, "Connection successful"

        elif db_type == "mongodb":
            from pymongo import MongoClient
            uri = params.get("uri", "mongodb://localhost:27017")
            client = MongoClient(uri, serverSelectionTimeoutMS=5000)
            client.admin.command("ping")
            client.close()
            return True, "Connection successful"

        elif db_type == "oracle":
            import oracledb
            if "uri" in params:
                conn = oracledb.connect(dsn=params["uri"])
            else:
                conn = oracledb.connect(**params)
            conn.close()
            return True, "Connection successful"

        return False, f"Unsupported database type: {db_type}"

    except Exception as e:
        return False, str(e)


def get_connection(db_type: str, config: ConnectionConfig):
    """Create and return a database connection."""
    check_connection_allowed(db_type, config)
    params = build_connection_params(db_type, config)

    if db_type == "postgresql":
        import psycopg2
        if "uri" in params:
            return psycopg2.connect(params["uri"], connect_timeout=CONNECT_TIMEOUT)
        return psycopg2.connect(**params, connect_timeout=CONNECT_TIMEOUT)

    elif db_type == "mysql":
        import pymysql
        if "uri" in params:
            return pymysql.connect(**_parse_mysql_uri(params["uri"]), connect_timeout=CONNECT_TIMEOUT)
        return pymysql.connect(**params, connect_timeout=CONNECT_TIMEOUT)

    elif db_type == "mongodb":
        from pymongo import MongoClient
        uri = params.get("uri", "mongodb://localhost:27017")
        client = MongoClient(uri, serverSelectionTimeoutMS=10000)
        db_name = config.database or "admin"
        if config.uri:
            from urllib.parse import urlparse
            parsed = urlparse(config.uri)
            db_name = parsed.path.lstrip("/") or "admin"
        return client, client[db_name]

    elif db_type == "oracle":
        import oracledb
        if "uri" in params:
            return oracledb.connect(dsn=params["uri"])
        return oracledb.connect(**params)

    raise ValueError(f"Unsupported database type: {db_type}")


def _parse_mysql_uri(uri: str) -> dict:
    """Parse a MySQL URI into pymysql connect kwargs."""
    from urllib.parse import urlparse
    from urllib.parse import parse_qsl, unquote

    p = urlparse(uri)
    params = {
        "host": p.hostname or "localhost",
        "port": p.port or 3306,
        "user": unquote(p.username or "root"),
        "password": unquote(p.password or ""),
        "database": unquote(p.path.lstrip("/")) or "",
    }
    ssl = _mysql_ssl({k.lower(): v.lower() for k, v in parse_qsl(p.query)})
    if ssl is not None:
        params["ssl"] = ssl
    return params


def _mysql_ssl(query: dict) -> dict | None:
    """TLS options from the URI query. Cloud MySQL (PlanetScale, Aiven, TiDB...) requires TLS.
    - verify: ssl-mode=VERIFY_CA/VERIFY_IDENTITY, sslaccept=strict, ssl=true → check the certificate
    - encrypt only: ssl-mode=REQUIRED / sslmode=require"""
    import ssl as _ssl

    import certifi

    mode = query.get("ssl-mode") or query.get("sslmode") or ""
    if mode in ("verify_ca", "verify_identity", "verify-ca", "verify-full") \
            or query.get("sslaccept") == "strict" or query.get("ssl") in ("true", "1"):
        return {"ca": certifi.where()}
    if mode in ("required", "require"):
        return {"check_hostname": False, "verify_mode": _ssl.CERT_NONE}
    return None
