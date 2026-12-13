from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from sqlalchemy import Engine, inspect
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.db.database import Base, create_db_engine, create_session_factory
from app.db.models import Booking, Event, User


@pytest.fixture
def db_session_factory(tmp_path: Path) -> Iterator[tuple[Engine, sessionmaker[Session]]]:
    db_path = tmp_path / "models_test.db"
    engine = create_db_engine(f"sqlite:///{db_path}")
    Base.metadata.create_all(bind=engine)
    session_factory = create_session_factory(engine)
    try:
        yield engine, session_factory
    finally:
        engine.dispose()


def _make_user(
    *,
    name: str = "Alice",
    email: str = "alice@example.com",
    password_hash: str = "hashed_pw",
    role: str | None = None,
) -> User:
    kwargs: dict[str, object] = {
        "name": name,
        "email": email,
        "password_hash": password_hash,
    }
    if role is not None:
        kwargs["role"] = role
    return User(**kwargs)


def _make_event(
    *,
    event_code: str = "EVT-101",
    name: str = "Indie Rock Night",
    venue: str = "Blue Note",
    category: str = "concert",
    ticket_price_paise: int = 49950,
    seats_available: int = 100,
) -> Event:
    return Event(
        event_code=event_code,
        name=name,
        venue=venue,
        category=category,
        event_time=datetime.now(UTC) + timedelta(days=7),
        ticket_price_paise=ticket_price_paise,
        seats_available=seats_available,
    )


def test_create_all_creates_expected_tables_and_indexes(
    db_session_factory: tuple[Engine, sessionmaker[Session]],
) -> None:
    engine, _ = db_session_factory
    inspector = inspect(engine)

    assert set(inspector.get_table_names()) == {"users", "events", "bookings"}

    event_indexed_cols = {
        col for idx in inspector.get_indexes("events") for col in idx["column_names"]
    }
    assert {"event_time", "category", "ticket_price_paise"}.issubset(event_indexed_cols)
    assert "name" not in event_indexed_cols
    assert "venue" not in event_indexed_cols

    booking_indexed_cols = {
        col for idx in inspector.get_indexes("bookings") for col in idx["column_names"]
    }
    assert {"user_id", "event_id"}.issubset(booking_indexed_cols)


def test_happy_path_persistence_defaults_and_relationships(
    db_session_factory: tuple[Engine, sessionmaker[Session]],
) -> None:
    _, session_factory = db_session_factory

    with session_factory() as session:
        user = _make_user()
        paid_event = _make_event(event_code="EVT-PAID", ticket_price_paise=49950)
        free_event = _make_event(event_code="EVT-FREE", ticket_price_paise=0, seats_available=0)
        session.add_all([user, paid_event, free_event])
        session.flush()

        booking = Booking(
            user_id=user.id,
            event_id=paid_event.id,
            tickets=2,
            unit_price_paise=49950,
            total_price_paise=99900,
        )
        session.add(booking)
        session.commit()

        assert user.role == "user"
        assert user.created_at is not None
        assert paid_event.created_at is not None
        assert free_event.ticket_price_paise == 0
        assert free_event.seats_available == 0
        assert booking.status == "confirmed"
        assert booking.booked_at is not None

        session.refresh(user)
        session.refresh(paid_event)
        session.refresh(booking)

        assert booking.user == user
        assert booking.event == paid_event
        assert user.bookings == [booking]
        assert paid_event.bookings == [booking]


def test_unique_user_email_constraint(
    db_session_factory: tuple[Engine, sessionmaker[Session]],
) -> None:
    _, session_factory = db_session_factory

    with session_factory() as session:
        session.add(_make_user(email="dup@example.com"))
        session.commit()

        session.add(_make_user(name="Bob", email="dup@example.com"))
        with pytest.raises(IntegrityError):
            session.commit()


def test_unique_event_code_constraint(
    db_session_factory: tuple[Engine, sessionmaker[Session]],
) -> None:
    _, session_factory = db_session_factory

    with session_factory() as session:
        session.add(_make_event(event_code="EVT-DUP"))
        session.commit()

        session.add(_make_event(event_code="EVT-DUP", name="Another Event"))
        with pytest.raises(IntegrityError):
            session.commit()


def test_user_role_check_constraint(
    db_session_factory: tuple[Engine, sessionmaker[Session]],
) -> None:
    _, session_factory = db_session_factory

    with session_factory() as session:
        session.add(_make_user(role="superadmin"))
        with pytest.raises(IntegrityError):
            session.commit()


@pytest.mark.parametrize(
    ("ticket_price_paise", "seats_available"),
    [
        (-1, 10),
        (5000, -1),
    ],
)
def test_event_check_constraints(
    db_session_factory: tuple[Engine, sessionmaker[Session]],
    ticket_price_paise: int,
    seats_available: int,
) -> None:
    _, session_factory = db_session_factory

    with session_factory() as session:
        session.add(
            _make_event(
                ticket_price_paise=ticket_price_paise,
                seats_available=seats_available,
            )
        )
        with pytest.raises(IntegrityError):
            session.commit()


@pytest.mark.parametrize(
    ("tickets", "unit_price_paise", "total_price_paise", "status"),
    [
        (0, 1000, 0, "confirmed"),
        (-2, 1000, 1000, "confirmed"),
        (1, -1, 1000, "confirmed"),
        (1, 1000, -1, "confirmed"),
        (1, 1000, 1000, "pending"),
    ],
)
def test_booking_check_constraints(
    db_session_factory: tuple[Engine, sessionmaker[Session]],
    tickets: int,
    unit_price_paise: int,
    total_price_paise: int,
    status: str,
) -> None:
    _, session_factory = db_session_factory

    with session_factory() as session:
        user = _make_user()
        event = _make_event()
        session.add_all([user, event])
        session.commit()

        booking = Booking(
            user_id=user.id,
            event_id=event.id,
            tickets=tickets,
            unit_price_paise=unit_price_paise,
            total_price_paise=total_price_paise,
            status=status,
        )
        session.add(booking)
        with pytest.raises(IntegrityError):
            session.commit()


def test_booking_rejects_nonexistent_foreign_keys(
    db_session_factory: tuple[Engine, sessionmaker[Session]],
) -> None:
    _, session_factory = db_session_factory

    with session_factory() as session:
        user = _make_user()
        event = _make_event()
        session.add_all([user, event])
        session.commit()

        bad_user_booking = Booking(
            user_id=99999,
            event_id=event.id,
            tickets=1,
            unit_price_paise=49950,
            total_price_paise=49950,
        )
        session.add(bad_user_booking)
        with pytest.raises(IntegrityError):
            session.commit()
        session.rollback()

        bad_event_booking = Booking(
            user_id=user.id,
            event_id=99999,
            tickets=1,
            unit_price_paise=49950,
            total_price_paise=49950,
        )
        session.add(bad_event_booking)
        with pytest.raises(IntegrityError):
            session.commit()


def test_on_delete_restrict_blocks_deleting_user_or_event_with_bookings(
    db_session_factory: tuple[Engine, sessionmaker[Session]],
) -> None:
    _, session_factory = db_session_factory

    with session_factory() as session:
        user = _make_user()
        event = _make_event()
        session.add_all([user, event])
        session.flush()

        booking = Booking(
            user_id=user.id,
            event_id=event.id,
            tickets=2,
            unit_price_paise=49950,
            total_price_paise=99900,
        )
        session.add(booking)
        session.commit()
        user_id = user.id
        event_id = event.id

    with session_factory() as session:
        stored_event = session.get(Event, event_id)
        assert stored_event is not None
        session.delete(stored_event)
        with pytest.raises(IntegrityError):
            session.commit()
        session.rollback()

        stored_user = session.get(User, user_id)
        assert stored_user is not None
        session.delete(stored_user)
        with pytest.raises(IntegrityError):
            session.commit()
