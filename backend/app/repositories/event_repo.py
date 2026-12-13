from datetime import datetime

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.clock import ensure_utc
from app.db.models import Event


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class EventRepository:
    """SQLAlchemy repository for Event queries and mutations."""

    def __init__(self, session: Session) -> None:
        self._session = session

    def get_by_id(self, event_id: int) -> Event | None:
        return self._session.get(Event, event_id)

    def get_by_code(self, event_code: str) -> Event | None:
        return self._session.scalar(select(Event).where(Event.event_code == event_code))

    def list_events(self, now: datetime, include_past: bool = False) -> list[Event]:
        stmt = select(Event)
        if not include_past:
            stmt = stmt.where(Event.event_time > ensure_utc(now))
        stmt = stmt.order_by(Event.event_time.asc(), Event.id.asc())
        return list(self._session.scalars(stmt).all())

    def search_events(
        self,
        *,
        name: str | None = None,
        venue: str | None = None,
        category: str | None = None,
        start_date: datetime | None = None,
        end_date: datetime | None = None,
        min_price_paise: int | None = None,
        max_price_paise: int | None = None,
        upcoming_only: bool = False,
        now: datetime | None = None,
    ) -> list[Event]:
        stmt = select(Event)

        if name is not None and name.strip():
            escaped_name = _escape_like(name.strip())
            stmt = stmt.where(Event.name.ilike(f"%{escaped_name}%", escape="\\"))
        if venue is not None and venue.strip():
            escaped_venue = _escape_like(venue.strip())
            stmt = stmt.where(Event.venue.ilike(f"%{escaped_venue}%", escape="\\"))
        if category is not None and category.strip():
            stmt = stmt.where(func.lower(Event.category) == category.strip().lower())
        if start_date is not None:
            stmt = stmt.where(Event.event_time >= ensure_utc(start_date))
        if end_date is not None:
            stmt = stmt.where(Event.event_time <= ensure_utc(end_date))
        if min_price_paise is not None:
            stmt = stmt.where(Event.ticket_price_paise >= min_price_paise)
        if max_price_paise is not None:
            stmt = stmt.where(Event.ticket_price_paise <= max_price_paise)
        if upcoming_only and now is not None:
            stmt = stmt.where(Event.event_time > ensure_utc(now))

        stmt = stmt.order_by(Event.event_time.asc(), Event.id.asc())
        return list(self._session.scalars(stmt).all())

    def create(
        self,
        *,
        event_code: str,
        name: str,
        venue: str,
        category: str,
        event_time: datetime,
        ticket_price_paise: int,
        seats_available: int,
    ) -> Event:
        event = Event(
            event_code=event_code,
            name=name,
            venue=venue,
            category=category,
            event_time=event_time,
            ticket_price_paise=ticket_price_paise,
            seats_available=seats_available,
        )
        self._session.add(event)
        return event

    def delete(self, event: Event) -> None:
        self._session.delete(event)

    def atomic_decrement_seats(self, event_id: int, tickets: int) -> int:
        stmt = (
            update(Event)
            .where(Event.id == event_id, Event.seats_available >= tickets)
            .values(seats_available=Event.seats_available - tickets)
        )
        result = self._session.execute(stmt)
        return int(result.rowcount or 0)

    def atomic_increment_seats(self, event_id: int, seats: int) -> int:
        stmt = (
            update(Event)
            .where(Event.id == event_id)
            .values(seats_available=Event.seats_available + seats)
        )
        result = self._session.execute(stmt)
        return int(result.rowcount or 0)
