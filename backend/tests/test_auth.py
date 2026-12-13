from datetime import timedelta
from pathlib import Path
from typing import Annotated

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.api.deps import require_admin
from app.core.clock import utc_now
from app.core.security import create_access_token
from app.db.models import User
from app.main import create_app

TEST_JWT_SECRET = "test-jwt-secret-with-at-least-32-bytes"
TEST_ADMIN_EMAIL = "admin@whim.local"
TEST_ADMIN_PASSWORD = "TestAdminPass987!"


def _create_test_app(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    db_name: str = "auth.db",
) -> FastAPI:
    monkeypatch.setenv("JWT_SECRET", TEST_JWT_SECRET)
    monkeypatch.setenv("JWT_ALGORITHM", "HS256")
    monkeypatch.setenv("JWT_EXPIRE_MINUTES", "60")
    monkeypatch.setenv("ADMIN_NAME", "Whim Admin")
    monkeypatch.setenv("ADMIN_EMAIL", TEST_ADMIN_EMAIL)
    monkeypatch.setenv("ADMIN_PASSWORD", TEST_ADMIN_PASSWORD)
    return create_app(database_url=f"sqlite:///{tmp_path / db_name}")


def test_register_happy_path_trims_name_lowercases_email_and_hides_password(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "register_ok.db")
    with TestClient(app) as client:
        response = client.post(
            "/api/auth/register",
            json={
                "name": "  Alice Johnson  ",
                "email": "  ALICE@Example.COM  ",
                "password": "Password123!",
            },
        )

        assert response.status_code == 201
        data = response.json()
        assert isinstance(data["id"], int)
        assert data["name"] == "Alice Johnson"
        assert data["email"] == "alice@example.com"
        assert data["role"] == "user"
        assert "password" not in data
        assert "password_hash" not in data


def test_register_duplicate_email_returns_409(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "register_dup.db")
    with TestClient(app) as client:
        first = client.post(
            "/api/auth/register",
            json={
                "name": "Alice",
                "email": "alice@example.com",
                "password": "Password123!",
            },
        )
        assert first.status_code == 201

        second = client.post(
            "/api/auth/register",
            json={
                "name": "Alice Two",
                "email": "  ALICE@Example.COM  ",
                "password": "AnotherPass123!",
            },
        )
        assert second.status_code == 409
        assert "detail" in second.json()


def test_register_rejects_client_supplied_role_with_422(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "register_role.db")
    with TestClient(app) as client:
        response = client.post(
            "/api/auth/register",
            json={
                "name": "Mallory",
                "email": "mallory@example.com",
                "password": "Password123!",
                "role": "admin",
            },
        )
        assert response.status_code == 422


@pytest.mark.parametrize(
    "payload",
    [
        {"name": "   ", "email": "alice@example.com", "password": "Password123!"},
        {"name": "Alice", "email": "not-an-email", "password": "Password123!"},
        {"name": "Alice", "email": "alice@example.com", "password": "short7!"},
        {"name": "Alice", "email": "alice@example.com", "password": "a" * 73},
        {"name": "Alice", "email": "alice@example.com", "password": "é" * 37},
    ],
)
def test_register_rejects_invalid_inputs_with_422(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    payload: dict[str, str],
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "register_invalid.db")
    with TestClient(app) as client:
        response = client.post("/api/auth/register", json=payload)
        assert response.status_code == 422


def test_login_registered_user_and_seeded_admin_return_token_and_user(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "login_ok.db")
    with TestClient(app) as client:
        reg_resp = client.post(
            "/api/auth/register",
            json={
                "name": "Alice",
                "email": "alice@example.com",
                "password": "Password123!",
            },
        )
        assert reg_resp.status_code == 201
        registered_user = reg_resp.json()

        user_login = client.post(
            "/api/auth/login",
            json={
                "email": "  ALICE@Example.COM  ",
                "password": "Password123!",
            },
        )
        assert user_login.status_code == 200
        user_body = user_login.json()
        assert user_body["token_type"] == "bearer"
        assert isinstance(user_body["access_token"], str)
        assert user_body["user"] == {
            "id": registered_user["id"],
            "name": "Alice",
            "email": "alice@example.com",
            "role": "user",
        }
        assert "password_hash" not in user_body["user"]

        admin_login = client.post(
            "/api/auth/login",
            json={
                "email": TEST_ADMIN_EMAIL,
                "password": TEST_ADMIN_PASSWORD,
            },
        )
        assert admin_login.status_code == 200
        admin_body = admin_login.json()
        assert admin_body["token_type"] == "bearer"
        assert admin_body["user"]["role"] == "admin"
        assert admin_body["user"]["email"] == TEST_ADMIN_EMAIL

        admin_me = client.get(
            "/api/auth/me",
            headers={"Authorization": f"Bearer {admin_body['access_token']}"},
        )
        assert admin_me.status_code == 200
        assert admin_me.json()["role"] == "admin"


def test_login_invalid_credentials_and_overlong_password_return_401(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "login_fail.db")
    with TestClient(app) as client:
        reg_resp = client.post(
            "/api/auth/register",
            json={
                "name": "Alice",
                "email": "alice@example.com",
                "password": "Password123!",
            },
        )
        assert reg_resp.status_code == 201

        wrong_password = client.post(
            "/api/auth/login",
            json={"email": "alice@example.com", "password": "WrongPassword123!"},
        )
        assert wrong_password.status_code == 401

        unknown_email = client.post(
            "/api/auth/login",
            json={"email": "nobody@example.com", "password": "Password123!"},
        )
        assert unknown_email.status_code == 401

        overlong_ascii = client.post(
            "/api/auth/login",
            json={"email": "alice@example.com", "password": "a" * 73},
        )
        assert overlong_ascii.status_code == 401

        overlong_utf8 = client.post(
            "/api/auth/login",
            json={"email": "alice@example.com", "password": "é" * 37},
        )
        assert overlong_utf8.status_code == 401


def test_auth_me_and_get_current_user_guard(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "auth_me.db")
    with TestClient(app) as client:
        reg_resp = client.post(
            "/api/auth/register",
            json={
                "name": "Alice",
                "email": "alice@example.com",
                "password": "Password123!",
            },
        )
        assert reg_resp.status_code == 201
        user_id = reg_resp.json()["id"]

        login_resp = client.post(
            "/api/auth/login",
            json={"email": "alice@example.com", "password": "Password123!"},
        )
        assert login_resp.status_code == 200
        token = login_resp.json()["access_token"]

        me_ok = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me_ok.status_code == 200
        assert me_ok.json() == {
            "id": user_id,
            "name": "Alice",
            "email": "alice@example.com",
            "role": "user",
        }

        missing_header = client.get("/api/auth/me")
        assert missing_header.status_code == 401

        for malformed in ["Basic abc", "Bearer", "Bearer   ", "Token abc"]:
            bad_header = client.get("/api/auth/me", headers={"Authorization": malformed})
            assert bad_header.status_code == 401

        tampered_token = f"{token[:-4]}xxxx"
        assert (
            client.get(
                "/api/auth/me", headers={"Authorization": f"Bearer {tampered_token}"}
            ).status_code
            == 401
        )

        wrong_secret_token = create_access_token(
            user_id=user_id,
            role="user",
            secret="wrong-secret-with-at-least-32-bytes",
            algorithm="HS256",
            expire_minutes=60,
            now=utc_now(),
        )
        assert (
            client.get(
                "/api/auth/me", headers={"Authorization": f"Bearer {wrong_secret_token}"}
            ).status_code
            == 401
        )

        expired_token = create_access_token(
            user_id=user_id,
            role="user",
            secret=TEST_JWT_SECRET,
            algorithm="HS256",
            expire_minutes=60,
            now=utc_now() - timedelta(hours=2),
        )
        assert (
            client.get(
                "/api/auth/me", headers={"Authorization": f"Bearer {expired_token}"}
            ).status_code
            == 401
        )

        missing_user_token = create_access_token(
            user_id=99999,
            role="user",
            secret=TEST_JWT_SECRET,
            algorithm="HS256",
            expire_minutes=60,
            now=utc_now(),
        )
        assert (
            client.get(
                "/api/auth/me", headers={"Authorization": f"Bearer {missing_user_token}"}
            ).status_code
            == 401
        )


def test_require_admin_rbac_guard(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app = _create_test_app(tmp_path, monkeypatch, "rbac.db")

    @app.get("/api/test-admin-only")
    def _admin_only_probe(_admin: Annotated[User, Depends(require_admin)]) -> dict[str, str]:
        return {"status": "admin-ok"}

    with TestClient(app) as client:
        unauth = client.get("/api/test-admin-only")
        assert unauth.status_code == 401

        client.post(
            "/api/auth/register",
            json={
                "name": "Regular User",
                "email": "user@example.com",
                "password": "Password123!",
            },
        )
        user_login = client.post(
            "/api/auth/login",
            json={"email": "user@example.com", "password": "Password123!"},
        )
        user_token = user_login.json()["access_token"]
        forbidden = client.get(
            "/api/test-admin-only",
            headers={"Authorization": f"Bearer {user_token}"},
        )
        assert forbidden.status_code == 403

        admin_login = client.post(
            "/api/auth/login",
            json={"email": TEST_ADMIN_EMAIL, "password": TEST_ADMIN_PASSWORD},
        )
        admin_token = admin_login.json()["access_token"]
        allowed = client.get(
            "/api/test-admin-only",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert allowed.status_code == 200
        assert allowed.json() == {"status": "admin-ok"}
