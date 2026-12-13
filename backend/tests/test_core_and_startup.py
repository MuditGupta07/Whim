from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from jwt import PyJWTError
from sqlalchemy import inspect, select

from app.core.clock import ensure_utc, utc_now
from app.core.config import load_settings
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.db.database import create_db_engine, create_session_factory
from app.db.models import User
from app.main import create_app


def test_hash_password_returns_salted_bcrypt_hash() -> None:
    plain = "StrongPass123!"
    hash_one = hash_password(plain)
    hash_two = hash_password(plain)

    assert isinstance(hash_one, str)
    assert hash_one != plain
    assert hash_one != hash_two
    assert hash_one.startswith("$2")


def test_verify_password_checks_matching_and_wrong_passwords() -> None:
    plain = "StrongPass123!"
    wrong = "WrongPass123!"
    hashed = hash_password(plain)

    assert verify_password(plain, hashed) is True
    assert verify_password(wrong, hashed) is False


@pytest.mark.parametrize(
    "invalid_password",
    [
        "",
        "short7!",
        "a" * 73,
        "é" * 37,  # 37 characters, but 74 UTF-8 bytes (> 72-byte bcrypt limit)
    ],
)
def test_hash_password_rejects_invalid_byte_lengths(invalid_password: str) -> None:
    with pytest.raises(ValueError):
        hash_password(invalid_password)


def test_access_token_round_trips_claims_and_rejects_invalid_tokens() -> None:
    secret = "test-jwt-secret-with-at-least-32-bytes"
    algorithm = "HS256"
    now = datetime.now(UTC)

    token = create_access_token(
        user_id=42,
        role="admin",
        secret=secret,
        algorithm=algorithm,
        expire_minutes=60,
        now=now,
    )
    payload = decode_access_token(token=token, secret=secret, algorithm=algorithm)

    assert str(payload["sub"]) == "42"
    assert payload["role"] == "admin"

    with pytest.raises((ValueError, PyJWTError)):
        decode_access_token(token=token, secret="wrong-jwt-secret-32-bytes-long!!", algorithm=algorithm)

    tampered = f"{token[:-4]}xxxx"
    with pytest.raises((ValueError, PyJWTError)):
        decode_access_token(token=tampered, secret=secret, algorithm=algorithm)

    expired_token = create_access_token(
        user_id=42,
        role="user",
        secret=secret,
        algorithm=algorithm,
        expire_minutes=60,
        now=now - timedelta(minutes=61),
    )
    with pytest.raises((ValueError, PyJWTError)):
        decode_access_token(token=expired_token, secret=secret, algorithm=algorithm)


def test_utc_now_returns_timezone_aware_utc_datetime() -> None:
    now = utc_now()
    assert isinstance(now, datetime)
    assert now.tzinfo is UTC
    assert now.utcoffset() == timedelta(0)


def test_ensure_utc_normalizes_naive_and_offset_datetimes() -> None:
    naive_dt = datetime(2026, 12, 13, 10, 30, 0)
    normalized_naive = ensure_utc(naive_dt)
    assert normalized_naive == datetime(2026, 12, 13, 10, 30, 0, tzinfo=UTC)
    assert normalized_naive.tzinfo is UTC

    ist = timezone(timedelta(hours=5, minutes=30))
    offset_dt = datetime(2026, 12, 13, 15, 30, 0, tzinfo=ist)
    normalized_offset = ensure_utc(offset_dt)
    assert normalized_offset == datetime(2026, 12, 13, 10, 0, 0, tzinfo=UTC)
    assert normalized_offset.tzinfo is UTC


def test_create_app_health_cors_tables_and_idempotent_admin_seeder(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    db_path = tmp_path / "startup.db"
    db_url = f"sqlite:///{db_path}"

    monkeypatch.setenv("ADMIN_NAME", "  Whim Admin  ")
    monkeypatch.setenv("ADMIN_EMAIL", "Admin.User@Whim.Local")
    monkeypatch.setenv("ADMIN_PASSWORD", "AdminPassword123!")
    monkeypatch.setenv("JWT_SECRET", "test-jwt-secret-with-at-least-32-bytes")
    monkeypatch.setenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")

    with TestClient(create_app(database_url=db_url)) as client:
        response = client.get("/api/health", headers={"Origin": "http://localhost:5173"})
        assert response.status_code == 200
        assert response.json() == {"status": "ok"}
        assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"

    # Second startup against the exact same database file must be idempotent.
    with TestClient(create_app(database_url=db_url)) as client:
        second_health = client.get("/api/health")
        assert second_health.status_code == 200
        assert second_health.json() == {"status": "ok"}

    engine = create_db_engine(db_url)
    try:
        table_names = set(inspect(engine).get_table_names())
        assert {"users", "events", "bookings"}.issubset(table_names)

        session_factory = create_session_factory(engine)
        with session_factory() as session:
            users = session.scalars(select(User)).all()
            assert len(users) == 1
            admin = users[0]
            assert admin.name == "Whim Admin"
            assert admin.email == "admin.user@whim.local"
            assert admin.role == "admin"
            assert admin.password_hash != "AdminPassword123!"
            assert verify_password("AdminPassword123!", admin.password_hash) is True
    finally:
        engine.dispose()


def test_load_settings_rejects_missing_or_placeholder_secrets_and_bad_algorithm(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    valid_secret = "a-strong-unique-jwt-secret-value-1234"
    valid_admin_password = "StrongUniqueAdminPass987!"

    monkeypatch.setenv("JWT_ALGORITHM", "HS256")
    monkeypatch.setenv("ADMIN_PASSWORD", valid_admin_password)

    monkeypatch.delenv("JWT_SECRET", raising=False)
    with pytest.raises(ValueError):
        load_settings()

    monkeypatch.setenv("JWT_SECRET", "change-me-in-production-use-32-plus-bytes")
    with pytest.raises(ValueError):
        load_settings()

    monkeypatch.setenv("JWT_SECRET", valid_secret)
    monkeypatch.delenv("ADMIN_PASSWORD", raising=False)
    with pytest.raises(ValueError):
        load_settings()

    monkeypatch.setenv("ADMIN_PASSWORD", "AdminPassword123!")
    with pytest.raises(ValueError):
        load_settings()

    monkeypatch.setenv("ADMIN_PASSWORD", valid_admin_password)
    for bad_alg in ("none", "RS256"):
        monkeypatch.setenv("JWT_ALGORITHM", bad_alg)
        with pytest.raises(ValueError):
            load_settings()
