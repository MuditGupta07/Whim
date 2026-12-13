from datetime import datetime

from sqlalchemy.orm import Session

from app.core.clock import ensure_utc
from app.core.exceptions import (
    BadRequestError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
    UnprocessableEntityError,
)
from app.db.models import Booking
from app.repositories.booking_repo import BookingRepository
from app.repositories.event_repo import EventRepository

MAX_INT32 = 2_147_483_647


def book_tickets(
    session: Session,
    *,
    user_id: int,
    event_id: int,
    tickets: int,
    now: datetime,
) -> Booking:
    """Book tickets atomically, snapshotting unit and total prices."""
    event_repo = EventRepository(session)
    booking_repo = BookingRepository(session)

    event = event_repo.get_by_id(event_id)
    if event is None:
        raise NotFoundError("Event not found")

    now_utc = ensure_utc(now)
    if ensure_utc(event.event_time) <= now_utc:
        raise BadRequestError("Cannot book an event that has already started")

    unit_price_paise = event.ticket_price_paise
    total_price_paise = unit_price_paise * tickets
    if total_price_paise > MAX_INT32:
        raise UnprocessableEntityError("Total booking price exceeds maximum supported amount")
    # Release read snapshot before the conditional UPDATE so SQLite WAL serializes writes cleanly.
    session.rollback()

    updated = event_repo.atomic_decrement_seats(event_id, tickets)
    if updated == 0:
        session.rollback()
        raise ConflictError("Not enough seats available")

    booking = booking_repo.create(
        user_id=user_id,
        event_id=event_id,
        tickets=tickets,
        unit_price_paise=unit_price_paise,
        total_price_paise=total_price_paise,
        booked_at=now_utc,
    )
    session.commit()
    session.expire_all()

    refreshed = booking_repo.get_by_id(booking.id)
    if refreshed is None:
        raise NotFoundError("Booking not found")
    return refreshed


def list_my_bookings(session: Session, user_id: int) -> list[Booking]:
    """Return all bookings for the authenticated user ordered newest-first."""
    return BookingRepository(session).list_by_user(user_id)


def cancel_booking(
    session: Session,
    *,
    user_id: int,
    booking_id: int,
    now: datetime,
) -> Booking:
    """Cancel a confirmed booking as its owner before event start and restore seats."""
    booking_repo = BookingRepository(session)
    event_repo = EventRepository(session)

    booking = booking_repo.get_by_id(booking_id)
    if booking is None:
        raise NotFoundError("Booking not found")
    if booking.user_id != user_id:
        raise ForbiddenError("Only the booking owner can cancel this booking")
    if booking.status != "confirmed":
        raise ConflictError("Booking is already cancelled")
    if ensure_utc(booking.event.event_time) <= ensure_utc(now):
        raise BadRequestError("Cannot cancel a booking after the event has started")

    booking_event_id = booking.event_id
    booking_tickets = booking.tickets
    # Release read snapshot before the conditional UPDATE so SQLite WAL serializes writes cleanly.
    session.rollback()

    updated = booking_repo.atomic_mark_cancelled(booking_id, user_id)
    if updated != 1:
        session.rollback()
        raise ConflictError("Booking is already cancelled")

    event_repo.atomic_increment_seats(booking_event_id, booking_tickets)
    session.commit()
    session.expire_all()

    refreshed = booking_repo.get_by_id(booking_id)
    if refreshed is None:
        raise NotFoundError("Booking not found")
    return refreshed
