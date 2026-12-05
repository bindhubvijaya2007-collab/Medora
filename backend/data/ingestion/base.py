"""HTTP client primitives for permitted data sources."""

from __future__ import annotations

import time
from typing import Any

import httpx

from app.core.config import settings


class DataSourceError(RuntimeError):
    """A source was unreachable, returned an error, or returned invalid data."""


class LicenceRequired(RuntimeError):
    """A licensed source was requested without the required licence or key."""


class HttpClient:
    """Small retrying JSON/text client with an identifying User-Agent."""

    def __init__(self, base_url: str, *, headers: dict[str, str] | None = None) -> None:
        self.base_url = base_url.rstrip("/")
        self.headers = {
            "User-Agent": settings.user_agent,
            "Accept": "application/json",
            **(headers or {}),
        }
        self.timeout = settings.http_timeout_seconds

    def _request(self, path: str, params: dict[str, Any] | None = None, *, accept: str = "application/json") -> httpx.Response:
        url = f"{self.base_url}{path}"
        last_error: Exception | None = None
        for attempt in range(3):
            try:
                with httpx.Client(timeout=self.timeout, follow_redirects=True) as client:
                    response = client.get(
                        url,
                        params=params,
                        headers={**self.headers, "Accept": accept},
                    )
                if response.status_code in {429, 500, 502, 503, 504}:
                    raise DataSourceError(f"{url} returned HTTP {response.status_code}")
                if response.status_code == 404:
                    return response
                response.raise_for_status()
                return response
            except (httpx.HTTPError, DataSourceError) as exc:
                last_error = exc
                if attempt < 2:
                    time.sleep(1.5 * (attempt + 1))
        raise DataSourceError(f"Could not retrieve {url}: {last_error}")

    def get_json(self, path: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        response = self._request(path, params)
        if response.status_code == 404:
            return {}
        try:
            payload = response.json()
        except ValueError as exc:
            raise DataSourceError(f"{path} did not return JSON") from exc
        if not isinstance(payload, dict):
            raise DataSourceError(f"{path} returned an unexpected JSON shape")
        return payload

    def get_text(self, path: str, params: dict[str, Any] | None = None) -> str:
        response = self._request(path, params, accept="application/xml, text/xml, */*")
        if response.status_code == 404:
            return ""
        return response.text
