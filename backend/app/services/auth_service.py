from collections.abc import Callable
from datetime import datetime

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.exceptions import ConflictError, UnauthorizedError
from app.core.security import create_access_token, hash_password, verify_password
from app.db.models import User
from app.repositories.user_repo import UserRepository


def register_user(
    session: Session,
    *,
    name: str,
    email: str,
    password: str,
    bcrypt_rounds: int = 12,
) -> User:
    """Register a standard user account with normalized email and bcrypt password hash."""
    repo = UserRepository(session)
    normalized_email = email.strip().lower()
    normalized_name = name.strip()

    if repo.get_by_email(normalized_email) is not None:
        raise ConflictError("Email is already registered")

    user = repo.create(
        name=normalized_name,
        email=normalized_email,
        password_hash=hash_password(password, rounds=bcrypt_rounds),
        role="user",
    )
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise ConflictError("Email is already registered") from exc

    session.refresh(user)
    return user


def login_user(
    session: Session,
    *,
    email: str,
    password: str,
    settings: Settings,
    clock: Callable[[], datetime],
) -> tuple[str, User]:
    """Authenticate credentials and issue a signed JWT access token."""
    repo = UserRepository(session)
    normalized_email = email.strip().lower()
    user = repo.get_by_email(normalized_email)

    if user is None or not verify_password(password, user.password_hash):
        raise UnauthorizedError("Invalid email or password")

    access_token = create_access_token(
        user_id=user.id,
        role=user.role,
        secret=settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
        expire_minutes=settings.jwt_expire_minutes,
        now=clock(),
    )
    return access_token, user
