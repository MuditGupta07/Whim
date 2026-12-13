from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.main import create_app

FIXED_NOW = datetime(2026, 12, 13, 12, 0, 0, tzinfo=UTC)
TEST_JWT_SECRET = "test-jwt-secret-with-at-least-32-bytes"
TEST_ADMIN_EMAIL = "admin@whim.local"
TEST_ADMIN_PASSWORD = "TestAdminPass987!"


def _create_test_app(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    db_name: str = "bookings.db",
) -> tuple[FastAPI, list[datetime]]:
    monkeypatch.setenv("JWT_SECRET", TEST_JWT_SECRET)
    monkeypatch.setenv("JWT_ALGORITHM", "HS256")
    monkeypatch.setenv("JWT_EXPIRE_MINUTES", "60")
    monkeypatch.setenv("ADMIN_NAME", "Whim Admin")
    monkeypatch.setenv("ADMIN_EMAIL", TEST_ADMIN_EMAIL)
    monkeypatch.setenv("ADMIN_PASSWORD", TEST_ADMIN_PASSWORD)
    current_time = [FIXED_NOW]
    app = create_app(
        database_url=f"sqlite:///{tmp_path / db_name}",
        clock=lambda: current_time[0],
    )
    return app, current_time


def _auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _login_admin(client: TestClient) -> str:
    resp = client.post(
        "/api/auth/login",
        json={"email": TEST_ADMIN_EMAIL, "password": TEST_ADMIN_PASSWORD},
    )
    assert resp.status_code == 200
    return resp.json()["access_token"]


def _register_and_login(
    client: TestClient,
    *,
    name: str,
    email: str,
    password: str = "Password123!",
) -> tuple[int, str]:
    reg = client.post(
        "/api/auth/register",
        json={"name": name, "email": email, "password": password},
    )
    assert reg.status_code == 201
    user_id = reg.json()["id"]

    login = client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )
    assert login.status_code == 200
    return user_id, login.json()["access_token"]


def _create_event(
    client: TestClient,
    admin_token: str,
    **overrides: Any,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "event_code": "BOOK-01",
        "name": "Symphony Night",
        "venue": "Grand Hall",
        "category": "concert",
        "event_time": (FIXED_NOW + timedelta(days=2)).isoformat(),
        "ticket_price": "499.50",
        "seats_available": 5,
    }
    payload.update(overrides)
    resp = client.post("/api/events", json=payload, headers=_auth_headers(admin_token))
    assert resp.status_code == 201
    return resp.json()


def _get_event_seats(client: TestClient, token: str, event_id: int) -> int:
    resp = client.get("/api/events?include_past=true", headers=_auth_headers(token))
    assert resp.status_code == 200
    for event in resp.json():
        if event["id"] == event_id:
            return event["seats_available"]
    raise AssertionError(f"Event {event_id} not found")


def test_book_event_happy_path_free_event_and_exact_capacity(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app, _ = _create_test_app(tmp_path, monkeypatch, "book_happy.db")
    with TestClient(app) as client:
        admin_token = _login_admin(client)
        user_id, user_token = _register_and_login(
            client, name="Alice", email="alice@example.com"
        )
        paid_event = _create_event(
            client,
            admin_token,
            event_code="PAID-01",
            ticket_price="499.50",
            seats_available=5,
        )
        free_event = _create_event(
            client,
            admin_token,
            event_code="FREE-01",
            ticket_price="0.00",
            seats_available=3,
        )

        book_resp = client.post(
            f"/api/events/{paid_event['id']}/book",
            json={"tickets": 2},
            headers=_auth_headers(user_token),
        )
        assert book_resp.status_code == 201
        booking = book_resp.json()
        assert isinstance(booking["id"], int)
        assert booking["user_id"] == user_id
        assert booking["event_id"] == paid_event["id"]
        assert booking["tickets"] == 2
        assert booking["unit_price"] == "499.50"
        assert booking["total_price"] == "999.00"
        assert booking["status"] == "confirmed"
        assert "booked_at" in booking
        assert booking["event"]["id"] == paid_event["id"]
        assert booking["event"]["event_code"] == "PAID-01"
        assert booking["event"]["name"] == paid_event["name"]
        assert booking["event"]["venue"] == paid_event["venue"]
        assert booking["event"]["category"] == paid_event["category"]
        assert "event_time" in booking["event"]
        assert _get_event_seats(client, user_token, paid_event["id"]) == 3

        exact_resp = client.post(
            f"/api/events/{paid_event['id']}/book",
            json={"tickets": 3},
            headers=_auth_headers(user_token),
        )
        assert exact_resp.status_code == 201
        assert _get_event_seats(client, user_token, paid_event["id"]) == 0

        sold_out_resp = client.post(
            f"/api/events/{paid_event['id']}/book",
            json={"tickets": 1},
            headers=_auth_headers(user_token),
        )
        assert sold_out_resp.status_code == 409
        assert "detail" in sold_out_resp.json()
        assert _get_event_seats(client, user_token, paid_event["id"]) == 0

        free_book = client.post(
            f"/api/events/{free_event['id']}/book",
            json={"tickets": 2},
            headers=_auth_headers(user_token),
        )
        assert free_book.status_code == 201
        assert free_book.json()["unit_price"] == "0.00"
        assert free_book.json()["total_price"] == "0.00"


@pytest.mark.parametrize(
    "payload",
    [
        {"tickets": 0},
        {"tickets": -2},
        {"tickets": 1.5},
        {"tickets": True},
        {"tickets": False},
        {"tickets": "2"},
        {},
    ],
)
def test_book_event_rejects_invalid_ticket_counts_and_preserves_seats(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    payload: dict[str, Any],
) -> None:
    app, _ = _create_test_app(tmp_path, monkeypatch, "book_invalid.db")
    with TestClient(app) as client:
        admin_token = _login_admin(client)
        _, user_token = _register_and_login(client, name="Alice", email="alice@example.com")
        event = _create_event(client, admin_token, seats_available=10)

        resp = client.post(
            f"/api/events/{event['id']}/book",
            json=payload,
            headers=_auth_headers(user_token),
        )
        assert resp.status_code == 422
        assert _get_event_seats(client, user_token, event["id"]) == 10


def test_book_event_rejects_insufficient_past_boundary_missing_and_unauth(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app, _ = _create_test_app(tmp_path, monkeypatch, "book_guards.db")
    with TestClient(app) as client:
        admin_token = _login_admin(client)
        _, user_token = _register_and_login(client, name="Alice", email="alice@example.com")

        upcoming = _create_event(client, admin_token, event_code="UP-1", seats_available=3)
        past = _create_event(
            client,
            admin_token,
            event_code="PAST-1",
            event_time=(FIXED_NOW - timedelta(minutes=1)).isoformat(),
            seats_available=5,
        )
        boundary = _create_event(
            client,
            admin_token,
            event_code="NOW-1",
            event_time=FIXED_NOW.isoformat(),
            seats_available=5,
        )

        assert (
            client.post(
                f"/api/events/{upcoming['id']}/book",
                json={"tickets": 1},
            ).status_code
            == 401
        )
        assert (
            client.post(
                "/api/events/99999/book",
                json={"tickets": 1},
                headers=_auth_headers(user_token),
            ).status_code
            == 404
        )

        over = client.post(
            f"/api/events/{upcoming['id']}/book",
            json={"tickets": 4},
            headers=_auth_headers(user_token),
        )
        assert over.status_code == 409
        assert "detail" in over.json()
        assert _get_event_seats(client, user_token, upcoming["id"]) == 3

        past_resp = client.post(
            f"/api/events/{past['id']}/book",
            json={"tickets": 1},
            headers=_auth_headers(user_token),
        )
        assert past_resp.status_code == 400
        assert _get_event_seats(client, user_token, past["id"]) == 5

        boundary_resp = client.post(
            f"/api/events/{boundary['id']}/book",
            json={"tickets": 1},
            headers=_auth_headers(user_token),
        )
        assert boundary_resp.status_code == 400
        assert _get_event_seats(client, user_token, boundary["id"]) == 5


def test_booking_price_snapshot_is_immutable_after_event_price_update(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app, _ = _create_test_app(tmp_path, monkeypatch, "price_snapshot.db")
    with TestClient(app) as client:
        admin_token = _login_admin(client)
        _, user_token = _register_and_login(client, name="Alice", email="alice@example.com")
        event = _create_event(
            client,
            admin_token,
            event_code="SNAP-01",
            ticket_price="499.50",
            seats_available=10,
        )

        booked = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 2},
            headers=_auth_headers(user_token),
        )
        assert booked.status_code == 201
        assert booked.json()["total_price"] == "999.00"

        updated = client.put(
            f"/api/events/{event['id']}",
            json={
                "event_code": "SNAP-01",
                "name": event["name"],
                "venue": event["venue"],
                "category": event["category"],
                "event_time": event["event_time"],
                "ticket_price": "750.00",
            },
            headers=_auth_headers(admin_token),
        )
        assert updated.status_code == 200
        assert updated.json()["ticket_price"] == "750.00"

        my_bookings = client.get("/api/bookings/me", headers=_auth_headers(user_token))
        assert my_bookings.status_code == 200
        items = my_bookings.json()
        assert len(items) == 1
        assert items[0]["unit_price"] == "499.50"
        assert items[0]["total_price"] == "999.00"


def test_add_seats_admin_only_and_validation(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app, _ = _create_test_app(tmp_path, monkeypatch, "add_seats.db")
    with TestClient(app) as client:
        admin_token = _login_admin(client)
        _, user_token = _register_and_login(client, name="Alice", email="alice@example.com")
        event = _create_event(client, admin_token, seats_available=10)

        assert (
            client.post(f"/api/events/{event['id']}/add-seats", json={"seats": 25}).status_code
            == 401
        )
        assert (
            client.post(
                f"/api/events/{event['id']}/add-seats",
                json={"seats": 25},
                headers=_auth_headers(user_token),
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/api/events/99999/add-seats",
                json={"seats": 25},
                headers=_auth_headers(admin_token),
            ).status_code
            == 404
        )

        ok = client.post(
            f"/api/events/{event['id']}/add-seats",
            json={"seats": 25},
            headers=_auth_headers(admin_token),
        )
        assert ok.status_code == 200
        assert ok.json()["seats_available"] == 35

        for bad_payload in [
            {"seats": 0},
            {"seats": -5},
            {"seats": 2.5},
            {"seats": True},
            {"seats": False},
            {"seats": "10"},
            {},
        ]:
            bad_resp = client.post(
                f"/api/events/{event['id']}/add-seats",
                json=bad_payload,
                headers=_auth_headers(admin_token),
            )
            assert bad_resp.status_code == 422


def test_my_bookings_returns_only_caller_bookings_newest_first(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app, current_time = _create_test_app(tmp_path, monkeypatch, "my_bookings.db")
    with TestClient(app) as client:
        assert client.get("/api/bookings/me").status_code == 401

        admin_token = _login_admin(client)
        _, alice_token = _register_and_login(client, name="Alice", email="alice@example.com")
        _, bob_token = _register_and_login(client, name="Bob", email="bob@example.com")

        event_one = _create_event(
            client, admin_token, event_code="EVT-A", ticket_price="150.00", seats_available=10
        )
        event_two = _create_event(
            client, admin_token, event_code="EVT-B", ticket_price="300.00", seats_available=10
        )

        first_alice = client.post(
            f"/api/events/{event_one['id']}/book",
            json={"tickets": 1},
            headers=_auth_headers(alice_token),
        )
        assert first_alice.status_code == 201

        current_time[0] = FIXED_NOW + timedelta(minutes=1)
        bob_booking = client.post(
            f"/api/events/{event_one['id']}/book",
            json={"tickets": 2},
            headers=_auth_headers(bob_token),
        )
        assert bob_booking.status_code == 201

        current_time[0] = FIXED_NOW + timedelta(minutes=2)
        second_alice = client.post(
            f"/api/events/{event_two['id']}/book",
            json={"tickets": 2},
            headers=_auth_headers(alice_token),
        )
        assert second_alice.status_code == 201

        alice_resp = client.get("/api/bookings/me", headers=_auth_headers(alice_token))
        assert alice_resp.status_code == 200
        alice_bookings = alice_resp.json()
        assert [b["id"] for b in alice_bookings] == [
            second_alice.json()["id"],
            first_alice.json()["id"],
        ]
        assert alice_bookings[0]["unit_price"] == "300.00"
        assert alice_bookings[0]["total_price"] == "600.00"
        assert set(alice_bookings[0]["event"].keys()) == {
            "id",
            "event_code",
            "name",
            "venue",
            "category",
            "event_time",
        }


def test_cancel_booking_owner_only_double_cancel_and_time_boundary(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app, current_time = _create_test_app(tmp_path, monkeypatch, "cancel_booking.db")
    with TestClient(app) as client:
        admin_token = _login_admin(client)
        _, alice_token = _register_and_login(client, name="Alice", email="alice@example.com")
        _, bob_token = _register_and_login(client, name="Bob", email="bob@example.com")

        event_time = FIXED_NOW + timedelta(minutes=30)
        event = _create_event(
            client,
            admin_token,
            event_code="CAN-01",
            event_time=event_time.isoformat(),
            seats_available=4,
        )

        alice_book_one = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 2},
            headers=_auth_headers(alice_token),
        ).json()
        alice_book_two = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 1},
            headers=_auth_headers(alice_token),
        ).json()
        assert _get_event_seats(client, alice_token, event["id"]) == 1

        # Unauthenticated and missing checks
        assert client.post(f"/api/bookings/{alice_book_one['id']}/cancel").status_code == 401
        assert (
            client.post(
                "/api/bookings/99999/cancel",
                headers=_auth_headers(alice_token),
            ).status_code
            == 404
        )

        # Another user and Admin are forbidden from cancelling Alice's booking
        assert (
            client.post(
                f"/api/bookings/{alice_book_one['id']}/cancel",
                headers=_auth_headers(bob_token),
            ).status_code
            == 403
        )
        assert (
            client.post(
                f"/api/bookings/{alice_book_one['id']}/cancel",
                headers=_auth_headers(admin_token),
            ).status_code
            == 403
        )
        assert _get_event_seats(client, alice_token, event["id"]) == 1

        # Owner cancels before event_time
        cancel_ok = client.post(
            f"/api/bookings/{alice_book_one['id']}/cancel",
            headers=_auth_headers(alice_token),
        )
        assert cancel_ok.status_code == 200
        assert cancel_ok.json()["status"] == "cancelled"
        assert _get_event_seats(client, alice_token, event["id"]) == 3

        # Another user can now book the restored seats
        bob_rebook = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 2},
            headers=_auth_headers(bob_token),
        )
        assert bob_rebook.status_code == 201
        assert _get_event_seats(client, alice_token, event["id"]) == 1

        # Double cancellation returns 409 and does not inflate seats
        double_cancel = client.post(
            f"/api/bookings/{alice_book_one['id']}/cancel",
            headers=_auth_headers(alice_token),
        )
        assert double_cancel.status_code == 409
        assert _get_event_seats(client, alice_token, event["id"]) == 1

        # Exact-start and post-start cancellation both return 400
        current_time[0] = event_time
        at_start = client.post(
            f"/api/bookings/{alice_book_two['id']}/cancel",
            headers=_auth_headers(alice_token),
        )
        assert at_start.status_code == 400
        assert _get_event_seats(client, alice_token, event["id"]) == 1

        current_time[0] = event_time + timedelta(minutes=1)
        after_start = client.post(
            f"/api/bookings/{alice_book_two['id']}/cancel",
            headers=_auth_headers(alice_token),
        )
        assert after_start.status_code == 400
        assert _get_event_seats(client, alice_token, event["id"]) == 1


def test_delete_event_restricted_when_confirmed_or_cancelled_bookings_exist(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app, _ = _create_test_app(tmp_path, monkeypatch, "delete_restricted.db")
    with TestClient(app) as client:
        admin_token = _login_admin(client)
        _, user_token = _register_and_login(client, name="Alice", email="alice@example.com")
        event = _create_event(client, admin_token, event_code="RES-01", seats_available=5)

        book_resp = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 1},
            headers=_auth_headers(user_token),
        )
        assert book_resp.status_code == 201
        booking_id = book_resp.json()["id"]

        delete_confirmed = client.delete(
            f"/api/events/{event['id']}",
            headers=_auth_headers(admin_token),
        )
        assert delete_confirmed.status_code == 409

        cancel_resp = client.post(
            f"/api/bookings/{booking_id}/cancel",
            headers=_auth_headers(user_token),
        )
        assert cancel_resp.status_code == 200

        delete_cancelled = client.delete(
            f"/api/events/{event['id']}",
            headers=_auth_headers(admin_token),
        )
        assert delete_cancelled.status_code == 409

        events_resp = client.get(
            "/api/events?include_past=true",
            headers=_auth_headers(admin_token),
        )
        assert events_resp.status_code == 200
        assert any(e["id"] == event["id"] for e in events_resp.json())


def test_book_and_add_seats_reject_oversized_counts_with_422(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app, _ = _create_test_app(tmp_path, monkeypatch, "oversized_counts.db")
    with TestClient(app) as client:
        admin_token = _login_admin(client)
        _, user_token = _register_and_login(client, name="Alice", email="alice@example.com")
        event = _create_event(client, admin_token, event_code="OVR-01", seats_available=10)

        oversized_book = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 2**40},
            headers=_auth_headers(user_token),
        )
        assert oversized_book.status_code == 422

        oversized_add = client.post(
            f"/api/events/{event['id']}/add-seats",
            json={"seats": 2**40},
            headers=_auth_headers(admin_token),
        )
        assert oversized_add.status_code == 422


def test_book_tickets_rejects_total_price_paise_32bit_overflow(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app, _ = _create_test_app(tmp_path, monkeypatch, "overflow_32bit.db")
    with TestClient(app) as client:
        admin_token = _login_admin(client)
        _, user_token = _register_and_login(client, name="Alice", email="alice@example.com")
        event = _create_event(
            client,
            admin_token,
            event_code="OVR-32BIT",
            ticket_price="10000000.00",
            seats_available=10,
        )

        resp = client.post(
            f"/api/events/{event['id']}/book",
            json={"tickets": 3},
            headers=_auth_headers(user_token),
        )
        assert resp.status_code == 422
        assert "detail" in resp.json()
        assert _get_event_seats(client, user_token, event["id"]) == 10
