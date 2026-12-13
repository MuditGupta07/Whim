from collections.abc import Callable, Generator
from datetime import datetime
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.core.security import decode_access_token
from app.db.database import get_db
from app.db.models import User
from app.repositories.user_repo import UserRepository

bearer_scheme = HTTPBearer(auto_error=False)


def get_settings(request: Request) -> Settings:
    """Provide the application Settings instance from app.state."""
    return request.app.state.settings


def get_clock(request: Request) -> Callable[[], datetime]:
    """Provide the injectable UTC clock callable from app.state."""
    return request.app.state.clock


def get_session(request: Request) -> Generator[Session, None, None]:
    """Yield a per-request SQLAlchemy Session."""
    yield from get_db(request.app.state.session_factory)


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    session: Annotated[Session, Depends(get_session)],
    settings: Annotated[Settings, Depends(get_settings)],
    clock: Annotated[Callable[[], datetime], Depends(get_clock)],
) -> User:
    """Validate the Bearer JWT and return the corresponding authenticated User."""
    if (
        credentials is None
        or credentials.scheme.lower() != "bearer"
        or not credentials.credentials.strip()
    ):
        raise UnauthorizedError("Not authenticated")

    try:
        payload = decode_access_token(
            credentials.credentials,
            secret=settings.jwt_secret,
            algorithm=settings.jwt_algorithm,
            now=clock(),
        )
    except ValueError as exc:
        raise UnauthorizedError("Invalid or expired token") from exc

    try:
        user_id = int(payload["sub"])
    except (KeyError, TypeError, ValueError) as exc:
        raise UnauthorizedError("Invalid or expired token") from exc

    user = UserRepository(session).get_by_id(user_id)
    if user is None:
        raise UnauthorizedError("User no longer exists")

    return user


def require_admin(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """Ensure the authenticated user holds the admin role."""
    if current_user.role != "admin":
        raise ForbiddenError("Admin access required")
    return current_user
