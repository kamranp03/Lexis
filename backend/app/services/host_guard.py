"""Web mode: only allow connections to public internet hosts (blocks SSRF into our own network).

Checked when a connection is saved AND right before every connect, because DNS can change.
"""
import ipaddress
import socket
from urllib.parse import urlsplit

from app.config import settings
from app.models.connection import ConnectionConfig

BLOCKED_MESSAGE = (
    "The web version can only connect to databases on the internet (e.g. Neon, Supabase, "
    "MongoDB Atlas, AWS RDS). For local or private databases, use the Lexis desktop app."
)


class HostNotAllowed(Exception):
    pass


def check_connection_allowed(db_type: str, config: ConnectionConfig) -> None:
    """Raise HostNotAllowed if any target host resolves to a non-public address (web mode only)."""
    if not settings.is_web:
        return
    for host in _target_hosts(db_type, config):
        for ip in _resolve(host):
            if not ip.is_global:  # private, loopback, link-local, reserved, multicast, CGNAT...
                raise HostNotAllowed(BLOCKED_MESSAGE)


def _target_hosts(db_type: str, config: ConnectionConfig) -> list[str]:
    if not config.uri:
        return [config.host or "localhost"]

    parts = urlsplit(config.uri)
    netloc = parts.netloc.rsplit("@", 1)[-1]  # drop user:password@
    if parts.scheme == "mongodb+srv":
        return _srv_targets(netloc)
    hosts = []
    for item in netloc.split(","):  # mongodb://h1:27017,h2:27017
        item = item.strip()
        if item.startswith("["):  # [ipv6]:port
            hosts.append(item[1:item.index("]")])
        elif item:
            hosts.append(item.rsplit(":", 1)[0] if item.count(":") == 1 else item)
    if not hosts:
        hosts = ["localhost"]
    return hosts


def _srv_targets(name: str) -> list[str]:
    import dns.resolver  # dnspython, installed with pymongo
    try:
        answers = dns.resolver.resolve(f"_mongodb._tcp.{name}", "SRV", lifetime=5)
    except Exception:
        raise HostNotAllowed(f"Could not look up {name}. Check the connection string.")
    return [str(a.target).rstrip(".") for a in answers]


def _resolve(host: str) -> list[ipaddress.IPv4Address | ipaddress.IPv6Address]:
    try:
        return [ipaddress.ip_address(host)]
    except ValueError:
        pass
    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror:
        raise HostNotAllowed(f"Could not find host '{host}'. Check the address.")
    return [ipaddress.ip_address(info[4][0].split("%")[0]) for info in infos]
