import json

import pytest

from app.services.query_guard import check_dangerous


@pytest.mark.parametrize("q", [
    "DROP TABLE users",
    "truncate orders",
    "DELETE FROM users",
    "UPDATE users SET active = false",
    "SELECT 1; DELETE FROM users",
    "WITH x AS (SELECT 1) DELETE FROM users",
])
def test_sql_dangerous(q):
    assert check_dangerous("postgresql", q)


@pytest.mark.parametrize("q", [
    "SELECT * FROM users",
    "DELETE FROM users WHERE id = 1",
    "UPDATE users SET active = false WHERE id = 2",
    "SELECT 'drop table users' AS note",
    "SELECT * FROM users -- delete from users",
    'SELECT "drop" FROM t',
    "INSERT INTO logs VALUES ('update everything')",
])
def test_sql_safe(q):
    assert check_dangerous("postgresql", q) is None


def test_mongo():
    assert check_dangerous("mongodb", json.dumps({"collection": "u", "method": "deleteMany", "filter": {}}))
    assert check_dangerous("mongodb", json.dumps({"collection": "u", "method": "updateMany", "update": {"$set": {"a": 1}}}))
    assert check_dangerous("mongodb", json.dumps({"collection": "u", "method": "deleteMany", "filter": {"a": 1}})) is None
    assert check_dangerous("mongodb", json.dumps({"collection": "u", "method": "find"})) is None
    assert check_dangerous("mongodb", "not json") is None


def test_mysql_uri_parsing_and_tls():
    from app.services.db_manager import _parse_mysql_uri

    p = _parse_mysql_uri("mysql://u:p%40ss@aws.connect.psdb.cloud/my%20db?sslaccept=strict")
    assert (p["user"], p["password"], p["database"]) == ("u", "p@ss", "my db")
    assert "ca" in p["ssl"]                                   # verified TLS
    assert _parse_mysql_uri("mysql://u:p@h/d?ssl-mode=REQUIRED")["ssl"]["check_hostname"] is False
    assert "ssl" not in _parse_mysql_uri("mysql://u:p@localhost/d")
