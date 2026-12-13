from datetime import datetime, timedelta
from typing import Any

import bcrypt
import jwt
from jwt import PyJWTError

from app.core.clock import ensure_utc, utc_now

MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_BYTES = 72
DEFAULT_BCRYPT_ROUNDS = 12


def hash_password(plain_password: str, rounds: int = DEFAULT_BCRYPT_ROUNDS) -> str:
    """Hash a plain-text password with bcrypt after enforcing length/byte bounds."""
    if not isinstance(plain_password, str):
        raise TypeError("Password must be a string")
    if len(plain_password) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"Password must be at least {MIN_PASSWORD_LENGTH} characters long")
    password_bytes = plain_password.encode("utf-8")
    if len(password_bytes) > MAX_PASSWORD_BYTES:
        raise ValueError(f"Password must not exceed {MAX_PASSWORD_BYTES} UTF-8 bytes")

    hashed = bcrypt.hashpw(password_bytes, bcrypt.gensalt(rounds=rounds))
    return hashed.decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plain-text password against a bcrypt hash safely."""
    if not isinstance(plain_password, str) or not isinstance(password_hash, str):
        return False
    if not password_hash:
        return False

    password_bytes = plain_password.encode("utf-8")
    if len(password_bytes) > MAX_PASSWORD_BYTES:
        return False

    try:
        return bcrypt.checkpw(password_bytes, password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(
    user_id: int | str,
    role: str,
    secret: str,
    algorithm: str = "HS256",
    expire_minutes: int = 60,
    now: datetime | None = None,
) -> str:
    """Create a signed JWT access token with sub, role, iat, and exp claims."""
    issued_at = ensure_utc(now) if now is not None else utc_now()
    expires_at = issued_at + timedelta(minutes=expire_minutes)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "role": role,
        "iat": issued_at,
        "exp": expires_at,
    }
    return jwt.encode(payload, secret, algorithm=algorithm)


def decode_access_token(
    token: str,
    secret: str,
    algorithm: str = "HS256",
    now: datetime | None = None,
) -> dict[str, Any]:
    """Decode and validate a JWT access token, enforcing required claims."""
    try:
        if now is None:
            payload = jwt.decode(
                token,
                secret,
                algorithms=[algorithm],
                options={"require": ["exp", "sub"]},
            )
        else:
            payload = jwt.decode(
                token,
                secret,
                algorithms=[algorithm],
                options={
                    "require": ["exp", "sub"],
                    "verify_exp": False,
                    "verify_iat": False,
                },
            )
            current_ts = ensure_utc(now).timestamp()
            if float(payload["exp"]) <= current_ts:
                raise ValueError("Token has expired")
            if "iat" in payload and float(payload["iat"]) > current_ts:
                raise ValueError("Token is not yet valid")
    except (PyJWTError, TypeError, ValueError) as exc:
        raise ValueError("Invalid or expired token") from exc

    if not payload.get("sub"):
        raise ValueError("Token missing subject claim")

    return payload
