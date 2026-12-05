"""Small in-process rate limiter for authentication endpoints.

This is deliberately simple and per-instance. A multi-instance deployment
should replace it with a shared Redis-backed limiter; that is documented in
``backend/governance/privacy/security_review.md``.
"""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass


@dataclass
class _Bucket:
    attempts: int = 0
    window_started: float = 0.0
    locked_until: float = 0.0


class RateLimiter:
    def __init__(self) -> None:
        self._buckets: dict[str, _Bucket] = {}
        self._lock = threading.Lock()

    def retry_after(self, key: str, *, limit: int, window_seconds: int, lockout_seconds: int) -> int | None:
        """Return seconds to wait if limited, else ``None`` and count an attempt."""
        now = time.monotonic()
        with self._lock:
            bucket = self._buckets.setdefault(key, _Bucket(window_started=now))
            if bucket.locked_until > now:
                return int(bucket.locked_until - now) + 1
            if now - bucket.window_started >= window_seconds:
                bucket.attempts = 0
                bucket.window_started = now
            bucket.attempts += 1
            if bucket.attempts > limit:
                bucket.locked_until = now + lockout_seconds
                bucket.attempts = 0
                return lockout_seconds
            return None

    def clear(self, key: str) -> None:
        with self._lock:
            self._buckets.pop(key, None)

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


limiter = RateLimiter()
