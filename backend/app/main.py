from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.api.routes_auth import router as auth_router
from app.api.routes_bookings import router as bookings_router
from app.api.routes_events import router as events_router
from app.core.clock import utc_now
from app.core.config import Settings, load_settings
from app.core.exceptions import AppError
from app.core.security import hash_password
from app.db.database import Base, create_db_engine, create_session_factory
from app.db.models import User


def _seed_admin_if_absent(session_factory: sessionmaker[Session], settings: Settings) -> None:
    """Create the initial admin account from settings if not already present."""
    with session_factory() as session:
        existing_admin = session.scalar(select(User).where(User.email == settings.admin_email))
        if existing_admin is not None:
            return

        admin = User(
            name=settings.admin_name,
            email=settings.admin_email,
            password_hash=hash_password(settings.admin_password, rounds=settings.bcrypt_rounds),
            role="admin",
        )
        session.add(admin)
        try:
            session.commit()
        except IntegrityError:
            session.rollback()


def create_app(
    database_url: str | None = None,
    clock: Callable[[], datetime] | None = None,
) -> FastAPI:
    """Build and configure the FastAPI application instance."""
    settings = load_settings(database_url_override=database_url)
    engine = create_db_engine(settings.database_url)
    session_factory = create_session_factory(engine)

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        try:
            Base.metadata.create_all(bind=engine)
            _seed_admin_if_absent(session_factory, settings)
            yield
        finally:
            engine.dispose()

    fastapi_app = FastAPI(title="Whim API", lifespan=lifespan)
    fastapi_app.state.settings = settings
    fastapi_app.state.engine = engine
    fastapi_app.state.session_factory = session_factory
    fastapi_app.state.clock = clock or utc_now

    fastapi_app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @fastapi_app.exception_handler(AppError)
    async def _handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})

    @fastapi_app.get("/api/health")
    def health_check() -> dict[str, str]:
        return {"status": "ok"}

    fastapi_app.include_router(auth_router)
    fastapi_app.include_router(events_router)
    fastapi_app.include_router(bookings_router)

    return fastapi_app
