"""Audit logging.

Audit records capture who did what, to which resource, with what outcome.
They never store passwords, tokens, clinical free text or full IP addresses;
IPs are hashed and free text is excluded.
"""

from __future__ import annotations

import hashlib
from typing import Any

from app.core.ids import new_id, utcnow
from app.database.repository import Repository


def hash_ip(ip: str | None) -> str | None:
    if not ip:
        return None
    return hashlib.sha256(ip.encode("utf-8")).hexdigest()


def record(
    repo: Repository,
    *,
    actor: dict[str, Any] | None,
    action: str,
    target_type: str | None = None,
    target_id: str | None = None,
    outcome: str = "success",
    context: dict[str, Any] | None = None,
    details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    context = context or {}
    entry = {
        "id": new_id("aud"),
        "actor_id": (actor or {}).get("id"),
        "actor_role": (actor or {}).get("role"),
        "action": action,
        "target_type": target_type,
        "target_id": target_id,
        "outcome": outcome,
        "ip_hash": hash_ip(context.get("ip")),
        "user_agent": (context.get("user_agent") or "")[:300] or None,
        "details": details or {"requestId": context.get("request_id")},
        "created_at": utcnow(),
    }
    return repo.insert("audit_logs", entry)


def list_logs(
    repo: Repository,
    *,
    limit: int = 50,
    offset: int = 0,
    actor_id: str | None = None,
) -> list[dict[str, Any]]:
    filters = {"actor_id": actor_id} if actor_id else None
    return repo.list("audit_logs", filters=filters, order_by="created_at", descending=True, limit=limit, offset=offset)
