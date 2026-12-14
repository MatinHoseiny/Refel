"""
Refel v2 Lightweight Sliding-Window Rate Limiter
Protects auth endpoints, public magic-link submissions, and general API routes
against brute-force, credential stuffing, and disk-fill spam with zero external deps.
"""

from collections import defaultdict, deque
import time
from typing import Deque, Dict, Tuple

from fastapi import HTTPException, Request, status


class SlidingWindowLimiter:
    def __init__(self) -> None:
        self._buckets: Dict[str, Deque[float]] = defaultdict(deque)
        self._last_sweep = time.monotonic()

    def _sweep(self, now: float) -> None:
        # Prevent unbounded memory growth from random IPs
        if now - self._last_sweep < 300:
            return
        self._last_sweep = now
        stale_keys = [k for k, q in self._buckets.items() if not q or (now - q[-1]) > 3600]
        for k in stale_keys:
            del self._buckets[k]

    def check(self, key: str, limit: int, window_seconds: int) -> Tuple[bool, int]:
        now = time.monotonic()
        self._sweep(now)
        q = self._buckets[key]
        cutoff = now - window_seconds
        while q and q[0] <= cutoff:
            q.popleft()
        if len(q) >= limit:
            retry_after = max(1, int(window_seconds - (now - q[0])))
            return False, retry_after
        q.append(now)
        return True, 0


limiter = SlidingWindowLimiter()


def get_client_ip(request: Request) -> str:
    """Extract client IP safely behind Cloudflare / Vercel / Render proxies."""
    cf_ip = request.headers.get("cf-connecting-ip")
    if cf_ip:
        return cf_ip.strip()[:64]
    xff = request.headers.get("x-forwarded-for")
    if xff:
        return xff.split(",")[0].strip()[:64]
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def enforce_rate_limit(request: Request, bucket: str, limit: int, window_seconds: int) -> None:
    ip = get_client_ip(request)
    allowed, retry_after = limiter.check(f"{bucket}:{ip}", limit, window_seconds)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many requests. Please wait {retry_after}s and try again.",
            headers={"Retry-After": str(retry_after)},
        )


def enforce_key_rate_limit(bucket: str, key: str, limit: int, window_seconds: int) -> None:
    allowed, retry_after = limiter.check(f"{bucket}:{key}", limit, window_seconds)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Submission limit reached for this link. Try again in {retry_after}s.",
            headers={"Retry-After": str(retry_after)},
        )
