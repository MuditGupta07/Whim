from datetime import datetime

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.clock import ensure_utc
from app.core.exceptions import BadRequestError, ConflictError, NotFoundError
from app.db.models import Event
from app.db.money import to_minor_units
from app.repositories.event_repo import EventRepository
from app.schemas.event import EventCreate, EventUpdate


def create_event(session: Session, payload: EventCreate) -> Event:
    """Create a new event, enforcing unique event_code."""
    repo = EventRepository(session)
    if repo.get_by_code(payload.event_code) is not None:
        raise ConflictError("Event code already exists")

    event = repo.create(
        event_code=payload.event_code,
        name=payload.name,
        venue=payload.venue,
        category=payload.category,
        event_time=payload.event_time,
        ticket_price_paise=to_minor_units(payload.ticket_price),
        seats_available=payload.seats_available,
    )
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise ConflictError("Event code already exists") from exc

    session.refresh(event)
    return event


def list_events(session: Session, now: datetime, include_past: bool = False) -> list[Event]:
    """List upcoming events, or all events when include_past is True."""
    return EventRepository(session).list_events(now=now, include_past=include_past)


def search_events(
    session: Session,
    *,
    now: datetime,
    name: str | None = None,
    venue: str | None = None,
    category: str | None = None,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    min_price_paise: int | None = None,
    max_price_paise: int | None = None,
    upcoming_only: bool = False,
) -> list[Event]:
    """Validate search range bounds and query matching events."""
    normalized_start = ensure_utc(start_date) if start_date is not None else None
    normalized_end = ensure_utc(end_date) if end_date is not None else None

    if normalized_start is not None and normalized_end is not None and normalized_start > normalized_end:
        raise BadRequestError("start_date must be less than or equal to end_date")

    if (
        min_price_paise is not None
        and max_price_paise is not None
        and min_price_paise > max_price_paise
    ):
        raise BadRequestError("min_price must be less than or equal to max_price")

    return EventRepository(session).search_events(
        name=name,
        venue=venue,
        category=category,
        start_date=normalized_start,
        end_date=normalized_end,
        min_price_paise=min_price_paise,
        max_price_paise=max_price_paise,
        upcoming_only=upcoming_only,
        now=now,
    )


def update_event(session: Session, event_id: int, payload: EventUpdate) -> Event:
    """Update an existing event, permitting keeping its own event_code."""
    repo = EventRepository(session)
    event = repo.get_by_id(event_id)
    if event is None:
        raise NotFoundError("Event not found")

    existing = repo.get_by_code(payload.event_code)
    if existing is not None and existing.id != event_id:
        raise ConflictError("Event code already exists")

    event.event_code = payload.event_code
    event.name = payload.name
    event.venue = payload.venue
    event.category = payload.category
    event.event_time = payload.event_time
    event.ticket_price_paise = to_minor_units(payload.ticket_price)
    event.seats_available = payload.seats_available

    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise ConflictError("Event code already exists") from exc

    session.refresh(event)
    return event


def delete_event(session: Session, event_id: int) -> None:
    """Delete an unbooked event, raising 409 Conflict if bookings exist."""
    repo = EventRepository(session)
    event = repo.get_by_id(event_id)
    if event is None:
        raise NotFoundError("Event not found")

    repo.delete(event)
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise ConflictError("Cannot delete event with existing bookings") from exc


def add_seats(session: Session, event_id: int, seats: int) -> Event:
    """Atomically add seats to an event and return the updated event."""
    repo = EventRepository(session)
    updated = repo.atomic_increment_seats(event_id, seats)
    if updated == 0:
        session.rollback()
        raise NotFoundError("Event not found")

    session.commit()
    session.expire_all()
    event = repo.get_by_id(event_id)
    if event is None:
        raise NotFoundError("Event not found")
    return event
