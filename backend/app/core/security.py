"""Password hashing, token creation and token hashing.

Passwords are hashed with ``hashlib.scrypt`` (memory-hard, in the standard
library, no native dependency). Stored refresh/verification tokens are hashed
with SHA-256 so a database leak does not expose usable tokens.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

import jwt

from app.core.config import settings

TokenType = Literal["access", "refresh", "email_verify", "password_reset"]

_SCRYPT_N = 2**14
_SCRYPT_R = 8
_SCRYPT_P = 1
_SCRYPT_LEN = 32


class TokenError(Exception):
    """Raised when a token is missing, expired, malformed or of the wrong type."""


def _b64(raw: bytes) -> str:
    return base64.b64encode(raw).decode("ascii")


def _unb64(value: str) -> bytes:
    return base64.b64decode(value.encode("ascii"))


def hash_password(password: str) -> str:
    """Return a salted scrypt hash in ``scrypt$n$r$p$salt$hash`` form."""
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=_SCRYPT_N,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
        dklen=_SCRYPT_LEN,
    )
    return f"scrypt${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${_b64(salt)}${_b64(digest)}"


def verify_password(password: str, stored: str | None) -> bool:
    """Constant-time verification of a password against a stored scrypt hash."""
    if not stored:
        return False
    try:
        scheme, n, r, p, salt_b64, hash_b64 = stored.split("$")
        if scheme != "scrypt":
            return False
        digest = hashlib.scrypt(
            password.encode("utf-8"),
            salt=_unb64(salt_b64),
            n=int(n),
            r=int(r),
            p=int(p),
            dklen=len(_unb64(hash_b64)),
        )
        return hmac.compare_digest(digest, _unb64(hash_b64))
    except (ValueError, TypeError):
        return False


def password_problems(password: str) -> list[str]:
    """Return human-readable policy problems; an empty list means acceptable."""
    problems: list[str] = []
    if len(password) < settings.password_min_length:
        problems.append(f"Use at least {settings.password_min_length} characters.")
    if not any(char.islower() for char in password):
        problems.append("Include a lowercase letter.")
    if not any(char.isupper() for char in password):
        problems.append("Include an uppercase letter.")
    if not any(char.isdigit() for char in password):
        problems.append("Include a number.")
    return problems


def hash_token(token: str) -> str:
    """Hash a bearer/refresh/verification token for storage."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def new_opaque_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


def _encode(payload: dict[str, Any]) -> str:
    return jwt.encode(payload, settings.jwt_secret.get_secret_value(), algorithm=settings.jwt_algorithm)


def create_access_token(*, subject: str, role: str, session_id: str, language: str) -> tuple[str, datetime]:
    now = datetime.now(timezone.utc)
    expires = now + timedelta(minutes=settings.access_token_minutes)
    token = _encode(
        {
            "sub": subject,
            "role": role,
            "sid": session_id,
            "lang": language,
            "type": "access",
            "iss": settings.jwt_issuer,
            "aud": settings.jwt_audience,
            "iat": int(now.timestamp()),
            "exp": int(expires.timestamp()),
            "jti": secrets.token_hex(8),
        }
    )
    return token, expires


def create_verification_token(*, subject: str, purpose: TokenType, minutes: int | None = None) -> tuple[str, datetime]:
    now = datetime.now(timezone.utc)
    ttl = minutes or settings.verification_token_minutes
    expires = now + timedelta(minutes=ttl)
    token = _encode(
        {
            "sub": subject,
            "type": purpose,
            "iss": settings.jwt_issuer,
            "aud": settings.jwt_audience,
            "iat": int(now.timestamp()),
            "exp": int(expires.timestamp()),
            "jti": secrets.token_hex(8),
        }
    )
    return token, expires


def decode_token(token: str, *, expected_type: TokenType | None = None) -> dict[str, Any]:
    """Decode and validate a JWT. Raises :class:`TokenError` on any failure."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret.get_secret_value(),
            algorithms=[settings.jwt_algorithm],
            audience=settings.jwt_audience,
            issuer=settings.jwt_issuer,
            options={"require": ["exp", "sub", "type"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise TokenError("The session token has expired.") from exc
    except jwt.PyJWTError as exc:
        raise TokenError("The session token is invalid.") from exc

    if expected_type and payload.get("type") != expected_type:
        raise TokenError("The token is not valid for this operation.")
    return payload


def token_expiry(payload: dict[str, Any]) -> datetime:
    return datetime.fromtimestamp(int(payload["exp"]), tz=timezone.utc)
