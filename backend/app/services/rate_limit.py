"""Per-IP rate limiting (in memory; fine for one server instance).

The client IP comes from request.client, so on Render uvicorn must run with
--proxy-headers --forwarded-allow-ips='*' (see render.yaml).
"""
from slowapi import Limiter
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address)
