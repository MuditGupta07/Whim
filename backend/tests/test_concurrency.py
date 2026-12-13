from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from pathlib import Path
from threading import Barrier
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db.database import create_db_engine, create_session_factory
from app.db.models import Booking
from app.main import create_app

FIXED_NOW = datetime(2026, 12, 13, 12, 0, 0, tzinfo=UTC)
TEST_JWT_SECRET = "test-jwt-secret-with-at-least-32-bytes"
TEST_ADMIN_EMAIL = "admin@whim.local"
TEST_ADMIN_PASSWORD = "TestAdminPass987!"


def _create_test_app(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    db_name: str,
) -> tuple[FastAPI, str]:
    monkeypatch.setenv("JWT_SECRET", TEST_JWT_SECRET)
    monkeypatch.setenv("JWT_ALGORITHM", "HS256")
    monkeypatch.setenv("JWT_EXPIRE_MINUTES", "60")
    monkeypatch.setenv("ADMIN_NAME", "Whim Admin")
    monkeypatch.setenv("ADMIN_EMAIL", TEST_ADMIN_EMAIL)
    monkeypatch.setenv("ADMIN_PASSWORD", TEST_ADMIN_PASSWORD)
    db_url = f"sqlite:///{tmp_path / db_name}"
    app = create_app(database_url=db_url, clock=lambda: FIXED_NOW)
    return app, db_url


def _auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _login_admin(client: TestClient) -> str:
    resp = client.post(
        "/api/auth/login",
        json={"email": TEST_ADMIN_EMAIL, "password": TEST_ADMIN_PASSWORD},
    )
    assert resp.status_code == 200
    return resp.json()["access_token"]


def _register_and_login_many(client: TestClient, count: int) -> list[str]:
    tokens: list[str] = []
    for idx in range(count):
        email = f"user{idx}@example.com"
        password = "Password123!"
        reg = client.post(
            "/api/auth/register",
            json={"name": f"User {idx}", "email": email, "password": password},
        )
        assert reg.status_code == 201
        login = client.post(
            "/api/auth/login",
            json={"email": email, "password": password},
        )
        assert login.status_code == 200
        tokens.append(login.json()["access_token"])
    return tokens


def _create_event(
    client: TestClient,
    admin_token: str,
    *,
    event_code: str,
    seats_available: int,
) -> dict[str, Any]:
    resp = client.post(
        "/api/events",
        json={
            "event_code": event_code,
            "name": f"Event {event_code}",
            "venue": "Main Hall",
            "category": "concert",
            "event_time": (FIXED_NOW + timedelta(days=2)).isoformat(),
            "ticket_price": "250.00",
            "seats_available": seats_available,
        },
        headers=_auth_headers(admin_token),
    )
    assert resp.status_code == 201
    return resp.json()


def _get_event_seats(client: TestClient, token: str, event_id: int) -> int:
    resp = client.get("/api/events", headers=_auth_headers(token))
    assert resp.status_code == 200
    for event in resp.json():
        if event["id"] == event_id:
            return event["seats_available"]
    raise AssertionError(f"Event {event_id} not found")


def _fetch_event_bookings(db_url: str, event_id: int) -> list[Booking]:
    engine = create_db_engine(db_url)
    try:
        session_factory = create_session_factory(engine)
        with session_factory() as session:
            return list(
                session.scalars(select(Booking).where(Booking.event_id == event_id)).all()
            )
    finally:
        engine.dispose()


def test_concurrent_overbooking_prevented(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app, db_url = _create_test_app(tmp_path, monkeypatch, "concurrent_overbook.db")
    with TestClient(app) as client:
        admin_token = _login_admin(client)
        user_tokens = _register_and_login_many(client, 5)
        event = _create_event(
            client, admin_token, event_code="RACE-OVER", seats_available=3
        )

        barrier = Barrier(5, timeout=10)

        def attempt_book(token: str) -> int:
            barrier.wait()
            resp = client.post(
                f"/api/events/{event['id']}/book",
                json={"tickets": 2},
                headers=_auth_headers(token),
            )
            return resp.status_code

        with ThreadPoolExecutor(max_workers=5) as executor:
            status_codes = list(executor.map(attempt_book, user_tokens))

        assert 500 not in status_codes
        assert status_codes.count(201) == 1
        assert status_codes.count(409) == 4
        assert _get_event_seats(client, admin_token, event["id"]) == 1

    bookings = _fetch_event_bookings(db_url, event["id"])
    confirmed = [b for b in bookings if b.status == "confirmed"]
    assert len(confirmed) == 1


def test_concurrent_exact_sellout_no_oversell(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app, db_url = _create_test_app(tmp_path, monkeypatch, "concurrent_sellout.db")
    with TestClient(app) as client:
        admin_token = _login_admin(client)
        user_tokens = _register_and_login_many(client, 10)
        event = _create_event(
            client, admin_token, event_code="RACE-SELLOUT", seats_available=5
        )

        barrier = Barrier(10, timeout=10)

        def attempt_book(token: str) -> int:
            barrier.wait()
            resp = client.post(
                f"/api/events/{event['id']}/book",
                json={"tickets": 1},
                headers=_auth_headers(token),
            )
            return resp.status_code

        with ThreadPoolExecutor(max_workers=10) as executor:
            status_codes = list(executor.map(attempt_book, user_tokens))

        assert 500 not in status_codes
        assert status_codes.count(201) == 5
        assert status_codes.count(409) == 5
        assert _get_event_seats(client, admin_token, event["id"]) == 0

    bookings = _fetch_event_bookings(db_url, event["id"])
    confirmed = [b for b in bookings if b.status == "confirmed"]
    assert len(confirmed) == 5


def test_concurrent_double_cancel_no_seat_inflation(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app, db_url = _create_test_app(tmp_path, monkeypatch, "concurrent_cancel.db")
    with TestClient(app) as client:
        admin_token = _login_admin(client)
        user_tokens = _register_and_login_many(client, 1)
        user_token = user_tokens[0]
        event = _create_event(
            client, admin_token, event_code="RACE-CANCEL", seats_available=10
        )

        book_resp = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 4},
            headers=_auth_headers(user_token),
        )
        assert book_resp.status_code == 201
        booking_id = book_resp.json()["id"]
        assert _get_event_seats(client, admin_token, event["id"]) == 6

        barrier = Barrier(5, timeout=10)

        def attempt_cancel(_idx: int) -> int:
            barrier.wait()
            resp = client.post(
                f"/api/bookings/{booking_id}/cancel",
                headers=_auth_headers(user_token),
            )
            return resp.status_code

        with ThreadPoolExecutor(max_workers=5) as executor:
            status_codes = list(executor.map(attempt_cancel, range(5)))

        assert 500 not in status_codes
        assert status_codes.count(200) == 1
        assert status_codes.count(409) == 4
        assert _get_event_seats(client, admin_token, event["id"]) == 10

        my_bookings = client.get("/api/bookings/me", headers=_auth_headers(user_token))
        assert my_bookings.status_code == 200
        assert my_bookings.json()[0]["status"] == "cancelled"

    bookings = _fetch_event_bookings(db_url, event["id"])
    assert len(bookings) == 1
    assert bookings[0].status == "cancelled"


def test_concurrent_duplicate_email_registration(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app, _ = _create_test_app(tmp_path, monkeypatch, "concurrent_register.db")
    with TestClient(app) as client:
        barrier = Barrier(5, timeout=10)

        def attempt_register(idx: int) -> int:
            barrier.wait()
            resp = client.post(
                "/api/auth/register",
                json={
                    "name": f"Alice {idx}",
                    "email": "race@example.com" if idx % 2 == 0 else "RACE@example.com",
                    "password": "Password123!",
                },
            )
            return resp.status_code

        with ThreadPoolExecutor(max_workers=5) as executor:
            status_codes = list(executor.map(attempt_register, range(5)))

        assert 500 not in status_codes
        assert status_codes.count(201) == 1
        assert status_codes.count(409) == 4


def test_concurrent_duplicate_event_code_creation(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app, _ = _create_test_app(tmp_path, monkeypatch, "concurrent_event_create.db")
    with TestClient(app) as client:
        admin_token = _login_admin(client)
        barrier = Barrier(5, timeout=10)

        def attempt_create(idx: int) -> int:
            barrier.wait()
            resp = client.post(
                "/api/events",
                json={
                    "event_code": "race-dup" if idx % 2 == 0 else "RACE-DUP",
                    "name": f"Event {idx}",
                    "venue": "Main Hall",
                    "category": "concert",
                    "event_time": (FIXED_NOW + timedelta(days=2)).isoformat(),
                    "ticket_price": "250.00",
                    "seats_available": 20,
                },
                headers=_auth_headers(admin_token),
            )
            return resp.status_code

        with ThreadPoolExecutor(max_workers=5) as executor:
            status_codes = list(executor.map(attempt_create, range(5)))

        assert 500 not in status_codes
        assert status_codes.count(201) == 1
        assert status_codes.count(409) == 4
