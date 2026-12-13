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
TEST_ADMIN_PASSWORD = "AdminPassword123!"


def _create_test_app(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    db_name: str = "events.db",
) -> FastAPI:
    monkeypatch.setenv("JWT_SECRET", TEST_JWT_SECRET)
    monkeypatch.setenv("JWT_ALGORITHM", "HS256")
    monkeypatch.setenv("JWT_EXPIRE_MINUTES", "60")
    monkeypatch.setenv("ADMIN_NAME", "Whim Admin")
    monkeypatch.setenv("ADMIN_EMAIL", TEST_ADMIN_EMAIL)
    monkeypatch.setenv("ADMIN_PASSWORD", TEST_ADMIN_PASSWORD)
    return create_app(
        database_url=f"sqlite:///{tmp_path / db_name}",
        clock=lambda: FIXED_NOW,
    )


def _auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _login_admin_and_user(client: TestClient) -> tuple[str, str]:
    admin_login = client.post(
        "/api/auth/login",
        json={"email": TEST_ADMIN_EMAIL, "password": TEST_ADMIN_PASSWORD},
    )
    assert admin_login.status_code == 200
    admin_token = admin_login.json()["access_token"]

    reg_resp = client.post(
        "/api/auth/register",
        json={
            "name": "Regular User",
            "email": "user@example.com",
            "password": "Password123!",
        },
    )
    assert reg_resp.status_code == 201

    user_login = client.post(
        "/api/auth/login",
        json={"email": "user@example.com", "password": "Password123!"},
    )
    assert user_login.status_code == 200
    user_token = user_login.json()["access_token"]
    return admin_token, user_token


def _create_event(
    client: TestClient,
    admin_token: str,
    **overrides: Any,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "event_code": "EVT-DEFAULT",
        "name": "Default Event",
        "venue": "City Hall",
        "category": "conference",
        "event_time": (FIXED_NOW + timedelta(days=2)).isoformat(),
        "ticket_price": "250.00",
        "seats_available": 50,
    }
    payload.update(overrides)
    response = client.post(
        "/api/events",
        json=payload,
        headers=_auth_headers(admin_token),
    )
    assert response.status_code == 201
    return response.json()


def test_create_event_normalizes_code_and_formats_money(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "create_event.db")
    with TestClient(app) as client:
        admin_token, _ = _login_admin_and_user(client)

        paid_resp = client.post(
            "/api/events",
            json={
                "event_code": "  rock-01  ",
                "name": "  Rock Night  ",
                "venue": "  Main Arena  ",
                "category": "  concert  ",
                "event_time": (FIXED_NOW + timedelta(days=5)).isoformat(),
                "ticket_price": "499.50",
                "seats_available": 120,
            },
            headers=_auth_headers(admin_token),
        )
        assert paid_resp.status_code == 201
        paid = paid_resp.json()
        assert isinstance(paid["id"], int)
        assert paid["event_code"] == "ROCK-01"
        assert paid["name"] == "Rock Night"
        assert paid["venue"] == "Main Arena"
        assert paid["category"] == "concert"
        assert paid["ticket_price"] == "499.50"
        assert paid["seats_available"] == 120
        assert "created_at" in paid

        numeric_price_resp = client.post(
            "/api/events",
            json={
                "event_code": "JAZZ-01",
                "name": "Jazz Evening",
                "venue": "Blue Note",
                "category": "concert",
                "event_time": (FIXED_NOW + timedelta(days=6)).isoformat(),
                "ticket_price": 499.5,
                "seats_available": 40,
            },
            headers=_auth_headers(admin_token),
        )
        assert numeric_price_resp.status_code == 201
        assert numeric_price_resp.json()["ticket_price"] == "499.50"

        free_resp = client.post(
            "/api/events",
            json={
                "event_code": "FREE-01",
                "name": "Community Meetup",
                "venue": "Library",
                "category": "conference",
                "event_time": (FIXED_NOW + timedelta(days=7)).isoformat(),
                "ticket_price": 0,
                "seats_available": 0,
            },
            headers=_auth_headers(admin_token),
        )
        assert free_resp.status_code == 201
        free_data = free_resp.json()
        assert free_data["ticket_price"] == "0.00"
        assert free_data["seats_available"] == 0


def test_create_event_duplicate_code_returns_409_and_enforces_rbac(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "create_dup_rbac.db")
    with TestClient(app) as client:
        admin_token, user_token = _login_admin_and_user(client)
        payload = {
            "event_code": "ROCK-01",
            "name": "Rock Night",
            "venue": "Arena",
            "category": "concert",
            "event_time": (FIXED_NOW + timedelta(days=3)).isoformat(),
            "ticket_price": "300.00",
            "seats_available": 50,
        }

        assert client.post("/api/events", json=payload).status_code == 401
        assert (
            client.post(
                "/api/events",
                json=payload,
                headers=_auth_headers(user_token),
            ).status_code
            == 403
        )

        first = client.post(
            "/api/events",
            json=payload,
            headers=_auth_headers(admin_token),
        )
        assert first.status_code == 201

        duplicate = client.post(
            "/api/events",
            json={**payload, "event_code": "  rock-01  "},
            headers=_auth_headers(admin_token),
        )
        assert duplicate.status_code == 409
        assert "detail" in duplicate.json()


@pytest.mark.parametrize(
    "overrides",
    [
        {"event_code": "   "},
        {"name": "   "},
        {"venue": "   "},
        {"category": "   "},
        {"ticket_price": -1},
        {"ticket_price": "10.501"},
        {"ticket_price": True},
        {"seats_available": -1},
        {"seats_available": 10.5},
        {"seats_available": True},
        {"seats_available": "10"},
    ],
)
def test_create_event_rejects_invalid_inputs_with_422(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    overrides: dict[str, Any],
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "create_invalid.db")
    with TestClient(app) as client:
        admin_token, _ = _login_admin_and_user(client)
        payload: dict[str, Any] = {
            "event_code": "EVT-100",
            "name": "Valid Name",
            "venue": "Valid Venue",
            "category": "concert",
            "event_time": (FIXED_NOW + timedelta(days=1)).isoformat(),
            "ticket_price": "100.00",
            "seats_available": 10,
        }
        payload.update(overrides)

        response = client.post(
            "/api/events",
            json=payload,
            headers=_auth_headers(admin_token),
        )
        assert response.status_code == 422


def test_list_events_requires_jwt_and_filters_upcoming_strictly(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "list_events.db")
    with TestClient(app) as client:
        assert client.get("/api/events").status_code == 401

        admin_token, user_token = _login_admin_and_user(client)
        _create_event(
            client,
            admin_token,
            event_code="PAST-01",
            event_time=(FIXED_NOW - timedelta(hours=1)).isoformat(),
        )
        _create_event(
            client,
            admin_token,
            event_code="BOUNDARY-01",
            event_time=FIXED_NOW.isoformat(),
        )
        _create_event(
            client,
            admin_token,
            event_code="UP-02",
            event_time=(FIXED_NOW + timedelta(hours=5)).isoformat(),
        )
        _create_event(
            client,
            admin_token,
            event_code="UP-01",
            event_time=(FIXED_NOW + timedelta(hours=2)).isoformat(),
        )

        upcoming_resp = client.get("/api/events", headers=_auth_headers(user_token))
        assert upcoming_resp.status_code == 200
        upcoming_codes = [item["event_code"] for item in upcoming_resp.json()]
        assert upcoming_codes == ["UP-01", "UP-02"]

        all_resp = client.get(
            "/api/events?include_past=true",
            headers=_auth_headers(user_token),
        )
        assert all_resp.status_code == 200
        all_codes = [item["event_code"] for item in all_resp.json()]
        assert all_codes == ["PAST-01", "BOUNDARY-01", "UP-01", "UP-02"]


def test_search_events_filters_and_upcoming_only_flag(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "search_events.db")
    with TestClient(app) as client:
        assert client.get("/api/events/search").status_code == 401

        admin_token, user_token = _login_admin_and_user(client)
        _create_event(
            client,
            admin_token,
            event_code="PAST-ROCK",
            name="Past Rock Fest",
            venue="Old Stadium",
            category="concert",
            event_time=(FIXED_NOW - timedelta(hours=2)).isoformat(),
            ticket_price="200.00",
        )
        _create_event(
            client,
            admin_token,
            event_code="UP-ROCK",
            name="Midnight Rock Live",
            venue="Grand Stadium",
            category="concert",
            event_time=(FIXED_NOW + timedelta(days=1)).isoformat(),
            ticket_price="500.00",
        )
        _create_event(
            client,
            admin_token,
            event_code="UP-CONF",
            name="PyCon India",
            venue="Tech Convention Center",
            category="conference",
            event_time=(FIXED_NOW + timedelta(days=3)).isoformat(),
            ticket_price="1200.00",
        )
        _create_event(
            client,
            admin_token,
            event_code="UP-SPORT",
            name="Championship Finals",
            venue="National Arena",
            category="sports",
            event_time=(FIXED_NOW + timedelta(days=5)).isoformat(),
            ticket_price="750.00",
        )

        headers = _auth_headers(user_token)

        by_name = client.get("/api/events/search?name=rock", headers=headers)
        assert by_name.status_code == 200
        assert [e["event_code"] for e in by_name.json()] == ["PAST-ROCK", "UP-ROCK"]

        by_name_upcoming = client.get(
            "/api/events/search?name=rock&upcoming_only=true",
            headers=headers,
        )
        assert by_name_upcoming.status_code == 200
        assert [e["event_code"] for e in by_name_upcoming.json()] == ["UP-ROCK"]

        by_venue = client.get("/api/events/search?venue=STADIUM", headers=headers)
        assert by_venue.status_code == 200
        assert [e["event_code"] for e in by_venue.json()] == ["PAST-ROCK", "UP-ROCK"]

        by_category = client.get("/api/events/search?category=CONCERT", headers=headers)
        assert by_category.status_code == 200
        assert [e["event_code"] for e in by_category.json()] == ["PAST-ROCK", "UP-ROCK"]

        start = (FIXED_NOW + timedelta(days=1)).isoformat()
        end = (FIXED_NOW + timedelta(days=3)).isoformat()
        by_date = client.get(
            "/api/events/search",
            params={"start_date": start, "end_date": end},
            headers=headers,
        )
        assert by_date.status_code == 200
        assert [e["event_code"] for e in by_date.json()] == ["UP-ROCK", "UP-CONF"]

        by_price = client.get(
            "/api/events/search",
            params={"min_price": "500.00", "max_price": "750.00"},
            headers=headers,
        )
        assert by_price.status_code == 200
        assert [e["event_code"] for e in by_price.json()] == ["UP-ROCK", "UP-SPORT"]

        combined = client.get(
            "/api/events/search",
            params={
                "category": "concert",
                "venue": "grand",
                "min_price": "400",
                "max_price": "600",
                "upcoming_only": "true",
            },
            headers=headers,
        )
        assert combined.status_code == 200
        assert [e["event_code"] for e in combined.json()] == ["UP-ROCK"]


def test_search_events_rejects_invalid_ranges_and_prices(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "search_invalid.db")
    with TestClient(app) as client:
        _, user_token = _login_admin_and_user(client)
        headers = _auth_headers(user_token)

        bad_dates = client.get(
            "/api/events/search",
            params={
                "start_date": (FIXED_NOW + timedelta(days=5)).isoformat(),
                "end_date": (FIXED_NOW + timedelta(days=1)).isoformat(),
            },
            headers=headers,
        )
        assert bad_dates.status_code == 400

        bad_prices = client.get(
            "/api/events/search",
            params={"min_price": "800.00", "max_price": "200.00"},
            headers=headers,
        )
        assert bad_prices.status_code == 400

        for params in [
            {"min_price": "-1"},
            {"max_price": "-5"},
            {"min_price": "10.501"},
            {"max_price": "10.501"},
        ]:
            invalid_price = client.get("/api/events/search", params=params, headers=headers)
            assert invalid_price.status_code == 422


def test_update_event_self_code_collision_missing_and_rbac(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "update_event.db")
    with TestClient(app) as client:
        admin_token, user_token = _login_admin_and_user(client)
        first = _create_event(client, admin_token, event_code="EVT-1")
        _create_event(client, admin_token, event_code="EVT-2")

        update_payload = {
            "event_code": "  evt-1  ",
            "name": "Updated Event Name",
            "venue": "Updated Venue",
            "category": "theatre",
            "event_time": (FIXED_NOW + timedelta(days=10)).isoformat(),
            "ticket_price": "799.25",
        }

        assert client.put(f"/api/events/{first['id']}", json=update_payload).status_code == 401
        assert (
            client.put(
                f"/api/events/{first['id']}",
                json=update_payload,
                headers=_auth_headers(user_token),
            ).status_code
            == 403
        )

        self_update = client.put(
            f"/api/events/{first['id']}",
            json=update_payload,
            headers=_auth_headers(admin_token),
        )
        assert self_update.status_code == 200
        updated = self_update.json()
        assert updated["event_code"] == "EVT-1"
        assert updated["name"] == "Updated Event Name"
        assert updated["venue"] == "Updated Venue"
        assert updated["category"] == "theatre"
        assert updated["ticket_price"] == "799.25"
        assert updated["seats_available"] == 50

        colliding_update = client.put(
            f"/api/events/{first['id']}",
            json={**update_payload, "event_code": "evt-2"},
            headers=_auth_headers(admin_token),
        )
        assert colliding_update.status_code == 409

        missing_update = client.put(
            "/api/events/99999",
            json=update_payload,
            headers=_auth_headers(admin_token),
        )
        assert missing_update.status_code == 404


def test_delete_event_unbooked_missing_and_rbac(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "delete_event.db")
    with TestClient(app) as client:
        admin_token, user_token = _login_admin_and_user(client)
        created = _create_event(client, admin_token, event_code="DEL-01")
        event_id = created["id"]

        assert client.delete(f"/api/events/{event_id}").status_code == 401
        assert (
            client.delete(
                f"/api/events/{event_id}",
                headers=_auth_headers(user_token),
            ).status_code
            == 403
        )
        assert (
            client.delete(
                "/api/events/99999",
                headers=_auth_headers(admin_token),
            ).status_code
            == 404
        )

        deleted = client.delete(
            f"/api/events/{event_id}",
            headers=_auth_headers(admin_token),
        )
        assert deleted.status_code == 204
        assert deleted.content == b""

        remaining = client.get(
            "/api/events?include_past=true",
            headers=_auth_headers(admin_token),
        )
        assert remaining.status_code == 200
        assert all(item["id"] != event_id for item in remaining.json())


def test_update_event_preserves_seats_and_rejects_seats_available_in_body(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "update_preserves_seats.db")
    with TestClient(app) as client:
        admin_token, user_token = _login_admin_and_user(client)
        created = _create_event(
            client,
            admin_token,
            event_code="KEEP-SEATS",
            seats_available=10,
            ticket_price="200.00",
        )

        book_resp = client.post(
            f"/api/events/{created['id']}/book",
            json={"tickets": 3},
            headers=_auth_headers(user_token),
        )
        assert book_resp.status_code == 201

        update_resp = client.put(
            f"/api/events/{created['id']}",
            json={
                "event_code": "KEEP-SEATS",
                "name": "Renamed Event",
                "venue": "New Venue",
                "category": created["category"],
                "event_time": created["event_time"],
                "ticket_price": "350.00",
            },
            headers=_auth_headers(admin_token),
        )
        assert update_resp.status_code == 200
        updated = update_resp.json()
        assert updated["name"] == "Renamed Event"
        assert updated["venue"] == "New Venue"
        assert updated["ticket_price"] == "350.00"
        assert updated["seats_available"] == 7

        forbidden_seats = client.put(
            f"/api/events/{created['id']}",
            json={
                "event_code": "KEEP-SEATS",
                "name": "Overwrite Attempt",
                "venue": "New Venue",
                "category": created["category"],
                "event_time": created["event_time"],
                "ticket_price": "350.00",
                "seats_available": 10,
            },
            headers=_auth_headers(admin_token),
        )
        assert forbidden_seats.status_code == 422


def test_search_events_escapes_sql_like_wildcards(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "search_wildcards.db")
    with TestClient(app) as client:
        admin_token, user_token = _login_admin_and_user(client)
        _create_event(
            client,
            admin_token,
            event_code="PCT-MATCH",
            name="50% Off Night",
            venue="Main Hall",
        )
        _create_event(
            client,
            admin_token,
            event_code="PCT-NO",
            name="500 Off Night",
            venue="Main Hall",
        )
        _create_event(
            client,
            admin_token,
            event_code="UND-MATCH",
            name="Indie Show",
            venue="Hall_1",
        )
        _create_event(
            client,
            admin_token,
            event_code="UND-NO",
            name="Indie Show 2",
            venue="Hallx1",
        )

        headers = _auth_headers(user_token)
        pct_resp = client.get(
            "/api/events/search",
            params={"name": "50% Off"},
            headers=headers,
        )
        assert pct_resp.status_code == 200
        assert [e["event_code"] for e in pct_resp.json()] == ["PCT-MATCH"]

        und_resp = client.get(
            "/api/events/search",
            params={"venue": "Hall_1"},
            headers=headers,
        )
        assert und_resp.status_code == 200
        assert [e["event_code"] for e in und_resp.json()] == ["UND-MATCH"]


@pytest.mark.parametrize(
    "overrides",
    [
        {"ticket_price": "99999999999999999999.00"},
        {"seats_available": 2**40},
    ],
)
def test_create_event_rejects_oversized_price_and_seats_with_422(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    overrides: dict[str, Any],
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "create_oversized.db")
    with TestClient(app) as client:
        admin_token, _ = _login_admin_and_user(client)
        payload: dict[str, Any] = {
            "event_code": "BIG-01",
            "name": "Oversized Event",
            "venue": "Main Hall",
            "category": "concert",
            "event_time": (FIXED_NOW + timedelta(days=2)).isoformat(),
            "ticket_price": "100.00",
            "seats_available": 10,
        }
        payload.update(overrides)

        resp = client.post(
            "/api/events",
            json=payload,
            headers=_auth_headers(admin_token),
        )
        assert resp.status_code == 422
