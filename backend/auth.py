"""
Refel v2 Authentication & Strict Tenant Authorization
- Bcrypt password hashing with safe 72-byte validation
- HS256 JWT with strict token scope separation:
  * scope="session" -> Header Authorization: Bearer ONLY (never accepted in URL query!)
  * scope="media"   -> Short-lived 20-min token ONLY for read-only private <img>/<audio> streams
"""

import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Optional
from uuid import UUID

import bcrypt
from fastapi import Depends, Header, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from database import get_db
from models import Client, Practitioner

DEFAULT_WEAK_SECRET = "development-secret-key-change-in-production"


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


def generate_magic_token(nbytes: int = 24) -> str:
    """Generate a cryptographically secure URL-safe token (192-bit entropy)."""
    return secrets.token_urlsafe(nbytes)


def hash_password(password: str) -> str:
    raw = password.encode("utf-8")
    if len(raw) > 72:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must be 72 characters or fewer.",
        )
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(raw, salt).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        raw = password.encode("utf-8")
        if len(raw) > 72:
            return False
        return bcrypt.checkpw(raw, password_hash.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def _sign_jwt(payload: dict) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    header_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(settings.secret_key.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(sig)}"


def create_access_token(
    practitioner_id: str,
    email: str,
    expires_minutes: Optional[int] = None,
) -> str:
    """Create a full session JWT (accepted ONLY in Authorization: Bearer header)."""
    ttl = (expires_minutes or settings.session_expiration_minutes) * 60
    now = int(time.time())
    return _sign_jwt(
        {
            "sub": str(practitioner_id),
            "email": email,
            "scope": "session",
            "iat": now,
            "exp": now + ttl,
        }
    )


def create_media_token(practitioner_id: str, expires_minutes: int = 30) -> str:
    """Create a short-lived read-only token scoped strictly to private coach media streams."""
    now = int(time.time())
    return _sign_jwt(
        {
            "sub": str(practitioner_id),
            "scope": "media",
            "iat": now,
            "exp": now + (expires_minutes * 60),
        }
    )


def decode_access_token(token: str, required_scope: str = "session") -> dict:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            raise ValueError("Malformed JWT")
        header_b64, payload_b64, sig_b64 = parts
        header = json.loads(_b64url_decode(header_b64).decode("utf-8"))
        if header.get("alg") != "HS256":
            raise ValueError("Unsupported algorithm")

        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        expected_sig = hmac.new(
            settings.secret_key.encode("utf-8"), signing_input, hashlib.sha256
        ).digest()
        provided_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, provided_sig):
            raise ValueError("Invalid signature")

        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            raise ValueError("Token expired")

        token_scope = payload.get("scope", "session")
        if required_scope == "session" and token_scope != "session":
            raise ValueError("Invalid token scope")
        if required_scope == "media" and token_scope not in ("media", "session"):
            raise ValueError("Invalid media token scope")

        return payload
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )


def _extract_bearer_token(authorization: Optional[str]) -> Optional[str]:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer" and parts[1].strip():
        return parts[1].strip()
    return None


async def _load_practitioner(db: AsyncSession, sub: str) -> Practitioner:
    try:
        practitioner_uuid = UUID(sub)
    except (TypeError, ValueError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject")

    result = await db.execute(select(Practitioner).where(Practitioner.id == practitioner_uuid))
    practitioner = result.scalar_one_or_none()
    if not practitioner:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account not found")
    return practitioner


async def get_current_practitioner(
    authorization: Optional[str] = Header(default=None),
    db: AsyncSession = Depends(get_db),
) -> Practitioner:
    """
    Require an authenticated Practitioner via Authorization: Bearer header ONLY.
    Query-string tokens are strictly rejected on all API endpoints.
    """
    token = _extract_bearer_token(authorization)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload = decode_access_token(token, required_scope="session")
    return await _load_practitioner(db, payload.get("sub", ""))


async def get_media_practitioner(
    authorization: Optional[str] = Header(default=None),
    media_token: Optional[str] = Query(default=None, alias="mt"),
    db: AsyncSession = Depends(get_db),
) -> Practitioner:
    """
    Dedicated dependency ONLY for read-only <img>/<audio> private coach media endpoints.
    Accepts Authorization header OR short-lived scoped media token (?mt=...).
    """
    bearer = _extract_bearer_token(authorization)
    if bearer:
        payload = decode_access_token(bearer, required_scope="media")
        return await _load_practitioner(db, payload.get("sub", ""))
    if media_token and media_token.strip():
        payload = decode_access_token(media_token.strip(), required_scope="media")
        if payload.get("scope") != "media":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Use a scoped media token for image/audio requests",
            )
        return await _load_practitioner(db, payload.get("sub", ""))
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required",
    )


async def ensure_client_access(
    db: AsyncSession,
    client_id: UUID,
    practitioner: Practitioner,
) -> Client:
    """Strict tenant check: coach can ONLY access clients they own."""
    result = await db.execute(select(Client).where(Client.id == client_id))
    client = result.scalar_one_or_none()
    if not client:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Client not found")
    if client.practitioner_id != practitioner.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this client",
        )
    return client
