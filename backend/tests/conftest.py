import pytest


@pytest.fixture(autouse=True)
def _default_test_env(monkeypatch: pytest.MonkeyPatch) -> None:
    """Provide safe, fast environment defaults for isolated backend tests."""
    defaults = {
        "JWT_SECRET": "test-jwt-secret-with-at-least-32-bytes",
        "JWT_ALGORITHM": "HS256",
        "JWT_EXPIRE_MINUTES": "60",
        "ADMIN_NAME": "Whim Admin",
        "ADMIN_EMAIL": "admin@whim.local",
        "ADMIN_PASSWORD": "TestAdminPass987!",
        "BCRYPT_ROUNDS": "4",
    }
    for key, value in defaults.items():
        monkeypatch.setenv(key, value)
