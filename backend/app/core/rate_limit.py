import time
from collections import defaultdict, deque
from threading import Lock
from typing import Deque, Dict

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.config import settings


class InMemoryRateLimitMiddleware(BaseHTTPMiddleware):
    """Lightweight sliding-window rate limiter per client IP and route tier."""

    def __init__(self, app):
        super().__init__(app)
        self._buckets: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = Lock()

    async def dispatch(self, request: Request, call_next):
        if settings.APP_ENV == "test":
            return await call_next(request)

        path = request.url.path
        if not path.startswith(settings.API_V1_PREFIX):
            return await call_next(request)

        forwarded = request.headers.get("x-forwarded-for")
        client_ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "unknown")

        is_auth_route = path.startswith(f"{settings.API_V1_PREFIX}/auth/")
        limit = settings.RATE_LIMIT_AUTH_PER_MINUTE if is_auth_route else settings.RATE_LIMIT_PER_MINUTE
        bucket_key = f"{client_ip}:{'auth' if is_auth_route else 'api'}"
        now = time.monotonic()
        window = 60.0

        with self._lock:
            q = self._buckets[bucket_key]
            while q and now - q[0] > window:
                q.popleft()
            if len(q) >= limit:
                retry_after = max(1, int(window - (now - q[0])))
                return JSONResponse(
                    status_code=429,
                    content={
                        "success": False,
                        "message": "Too many requests. Please try again shortly.",
                        "error_code": "RATE_LIMITED",
                    },
                    headers={"Retry-After": str(retry_after)},
                )
            q.append(now)

        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(limit)
        return response
