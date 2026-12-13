import os
from dataclasses import dataclass

from dotenv import load_dotenv

from app.db.database import DEFAULT_DATABASE_URL

DEFAULT_JWT_SECRET = "change-me-in-production-use-32-plus-bytes"
DEFAULT_JWT_ALGORITHM = "HS256"
DEFAULT_JWT_EXPIRE_MINUTES = 60
DEFAULT_ADMIN_NAME = "Whim Admin"
DEFAULT_ADMIN_EMAIL = "admin@whim.local"
DEFAULT_ADMIN_PASSWORD = "AdminPassword123!"
DEFAULT_CORS_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"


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


def _parse_cors_origins(raw_origins: str) -> list[str]:
    return [origin.strip() for origin in raw_origins.split(",") if origin.strip()]


def load_settings(database_url_override: str | None = None) -> Settings:
    """Load application settings from the environment, with optional DB URL override."""
    load_dotenv(override=False)

    database_url = database_url_override or os.getenv("DATABASE_URL") or DEFAULT_DATABASE_URL
    jwt_secret = os.getenv("JWT_SECRET") or DEFAULT_JWT_SECRET
    jwt_algorithm = os.getenv("JWT_ALGORITHM") or DEFAULT_JWT_ALGORITHM
    jwt_expire_minutes = int(os.getenv("JWT_EXPIRE_MINUTES") or str(DEFAULT_JWT_EXPIRE_MINUTES))
    admin_name = (os.getenv("ADMIN_NAME") or DEFAULT_ADMIN_NAME).strip()
    admin_email = (os.getenv("ADMIN_EMAIL") or DEFAULT_ADMIN_EMAIL).strip().lower()
    admin_password = os.getenv("ADMIN_PASSWORD") or DEFAULT_ADMIN_PASSWORD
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
    )
