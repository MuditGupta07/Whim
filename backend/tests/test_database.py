from pathlib import Path

import pytest
from sqlalchemy import MetaData, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.db.database import Base, create_db_engine, create_session_factory, get_db


def test_base_is_declarative_base_with_metadata() -> None:
    assert issubclass(Base, DeclarativeBase)
    assert isinstance(Base.metadata, MetaData)


def test_create_db_engine_creates_sqlite_file_on_connect(tmp_path: Path) -> None:
    db_path = tmp_path / "whim_test.db"
    engine = create_db_engine(f"sqlite:///{db_path}")
    try:
        with engine.connect() as conn:
            assert conn.execute(text("SELECT 1")).scalar_one() == 1
        assert db_path.exists()
    finally:
        engine.dispose()


def test_sqlite_pragmas_enabled_on_every_connection(tmp_path: Path) -> None:
    db_path = tmp_path / "pragmas.db"
    engine = create_db_engine(f"sqlite:///{db_path}")
    try:
        for _ in range(2):
            with engine.connect() as conn:
                foreign_keys = conn.execute(text("PRAGMA foreign_keys")).scalar_one()
                journal_mode = conn.execute(text("PRAGMA journal_mode")).scalar_one()
                busy_timeout = conn.execute(text("PRAGMA busy_timeout")).scalar_one()

                assert foreign_keys == 1
                assert str(journal_mode).lower() == "wal"
                assert busy_timeout == 5000
    finally:
        engine.dispose()


def test_create_db_engine_reads_database_url_from_env(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    db_path = tmp_path / "env_whim.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")

    engine = create_db_engine()
    try:
        with engine.connect() as conn:
            assert conn.execute(text("SELECT 1")).scalar_one() == 1
        assert db_path.exists()
    finally:
        engine.dispose()


def test_create_session_factory_configures_sessionmaker(tmp_path: Path) -> None:
    db_path = tmp_path / "session_factory.db"
    engine = create_db_engine(f"sqlite:///{db_path}")
    try:
        factory = create_session_factory(engine)
        assert isinstance(factory, sessionmaker)
        assert factory.kw["bind"] is engine
        assert factory.kw["autoflush"] is False
        assert factory.kw["expire_on_commit"] is False

        with factory() as session:
            assert isinstance(session, Session)
            assert session.bind is engine
            assert session.execute(text("SELECT 1")).scalar_one() == 1
    finally:
        engine.dispose()


def _make_tracked_factory(
    factory: sessionmaker[Session],
) -> tuple[sessionmaker[Session] | object, list[str]]:
    events: list[str] = []

    def tracked_factory() -> Session:
        session = factory()
        orig_rollback = session.rollback
        orig_close = session.close

        def tracked_rollback() -> None:
            events.append("rollback")
            orig_rollback()

        def tracked_close() -> None:
            events.append("close")
            orig_close()

        session.rollback = tracked_rollback  # type: ignore[method-assign]
        session.close = tracked_close  # type: ignore[method-assign]
        return session

    return tracked_factory, events


def test_get_db_yields_session_and_closes_cleanly(tmp_path: Path) -> None:
    db_path = tmp_path / "get_db_ok.db"
    engine = create_db_engine(f"sqlite:///{db_path}")
    try:
        factory = create_session_factory(engine)
        tracked_factory, events = _make_tracked_factory(factory)

        gen = get_db(tracked_factory)  # type: ignore[arg-type]
        session = next(gen)
        assert isinstance(session, Session)
        assert session.execute(text("SELECT 1")).scalar_one() == 1

        with pytest.raises(StopIteration):
            next(gen)

        assert events == ["close"]
    finally:
        engine.dispose()


def test_get_db_rolls_back_and_closes_on_exception(tmp_path: Path) -> None:
    db_path = tmp_path / "get_db_err.db"
    engine = create_db_engine(f"sqlite:///{db_path}")
    try:
        factory = create_session_factory(engine)
        tracked_factory, events = _make_tracked_factory(factory)

        gen = get_db(tracked_factory)  # type: ignore[arg-type]
        session = next(gen)
        assert isinstance(session, Session)

        with pytest.raises(RuntimeError, match="boom"):
            gen.throw(RuntimeError("boom"))

        assert events == ["rollback", "close"]
    finally:
        engine.dispose()
