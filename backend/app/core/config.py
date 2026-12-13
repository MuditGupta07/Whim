import os
from dataclasses import dataclass

from dotenv import load_dotenv

from app.db.database import DEFAULT_DATABASE_URL

PLACEHOLDER_JWT_SECRET = "change-me-in-production-use-32-plus-bytes"
PLACEHOLDER_ADMIN_PASSWORD = "AdminPassword123!"
SUPPORTED_JWT_ALGORITHMS = frozenset({"HS256"})
DEFAULT_JWT_ALGORITHM = "HS256"
DEFAULT_JWT_EXPIRE_MINUTES = 60
DEFAULT_ADMIN_NAME = "Whim Admin"
DEFAULT_ADMIN_EMAIL = "admin@whim.local"
DEFAULT_CORS_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"
DEFAULT_BCRYPT_ROUNDS = 12
MIN_BCRYPT_ROUNDS = 4
MAX_BCRYPT_ROUNDS = 14


@dataclass(frozen=True)
class Settings:
    """Application settings loaded from environment variables."""

    database_url: str
    jwt_secret: str
    jwt_algorithm: str
    jwt_expire_minutes: int
    admin_name: str
    admin_email: str
    admin_password: str
    cors_origins: list[str]
    bcrypt_rounds: int = DEFAULT_BCRYPT_ROUNDS


def _parse_cors_origins(raw_origins: str) -> list[str]:
    return [origin.strip() for origin in raw_origins.split(",") if origin.strip()]


def load_settings(database_url_override: str | None = None) -> Settings:
    """Load and validate application settings from the environment."""
    load_dotenv(override=False)

    database_url = database_url_override or os.getenv("DATABASE_URL") or DEFAULT_DATABASE_URL

    jwt_secret = (os.getenv("JWT_SECRET") or "").strip()
    if not jwt_secret or jwt_secret == PLACEHOLDER_JWT_SECRET:
        raise ValueError("JWT_SECRET must be set to a non-placeholder value")

    jwt_algorithm = (os.getenv("JWT_ALGORITHM") or DEFAULT_JWT_ALGORITHM).strip()
    if jwt_algorithm not in SUPPORTED_JWT_ALGORITHMS:
        raise ValueError(f"Unsupported JWT_ALGORITHM: {jwt_algorithm}")

    jwt_expire_minutes = int(os.getenv("JWT_EXPIRE_MINUTES") or str(DEFAULT_JWT_EXPIRE_MINUTES))
    admin_name = (os.getenv("ADMIN_NAME") or DEFAULT_ADMIN_NAME).strip()
    admin_email = (os.getenv("ADMIN_EMAIL") or DEFAULT_ADMIN_EMAIL).strip().lower()

    admin_password = os.getenv("ADMIN_PASSWORD") or ""
    if not admin_password.strip() or admin_password == PLACEHOLDER_ADMIN_PASSWORD:
        raise ValueError("ADMIN_PASSWORD must be set to a non-placeholder value")

    raw_rounds = (os.getenv("BCRYPT_ROUNDS") or str(DEFAULT_BCRYPT_ROUNDS)).strip()
    bcrypt_rounds = int(raw_rounds)
    if not (MIN_BCRYPT_ROUNDS <= bcrypt_rounds <= MAX_BCRYPT_ROUNDS):
        raise ValueError(
            f"BCRYPT_ROUNDS must be between {MIN_BCRYPT_ROUNDS} and {MAX_BCRYPT_ROUNDS}"
        )

    raw_cors = os.getenv("CORS_ORIGINS") or DEFAULT_CORS_ORIGINS

    return Settings(
        database_url=database_url,
        jwt_secret=jwt_secret,
        jwt_algorithm=jwt_algorithm,
        jwt_expire_minutes=jwt_expire_minutes,
        admin_name=admin_name,
        admin_email=admin_email,
        admin_password=admin_password,
        cors_origins=_parse_cors_origins(raw_cors),
        bcrypt_rounds=bcrypt_rounds,
    )
