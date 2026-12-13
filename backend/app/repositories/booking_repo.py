from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session, joinedload

from app.core.clock import ensure_utc
from app.db.models import Booking


class BookingRepository:
    """SQLAlchemy repository for Booking queries and atomic mutations."""

    def __init__(self, session: Session) -> None:
        self._session = session

    def get_by_id(self, booking_id: int) -> Booking | None:
        stmt = (
            select(Booking)
            .options(joinedload(Booking.event))
            .where(Booking.id == booking_id)
        )
        return self._session.scalar(stmt)

    def list_by_user(self, user_id: int) -> list[Booking]:
        stmt = (
            select(Booking)
            .options(joinedload(Booking.event))
            .where(Booking.user_id == user_id)
            .order_by(Booking.booked_at.desc(), Booking.id.desc())
        )
        return list(self._session.scalars(stmt).all())

    def create(
        self,
        *,
        user_id: int,
        event_id: int,
        tickets: int,
        unit_price_paise: int,
        total_price_paise: int,
        booked_at: datetime,
    ) -> Booking:
        booking = Booking(
            user_id=user_id,
            event_id=event_id,
            tickets=tickets,
            unit_price_paise=unit_price_paise,
            total_price_paise=total_price_paise,
            booked_at=ensure_utc(booked_at),
            status="confirmed",
        )
        self._session.add(booking)
        self._session.flush()
        return booking

    def atomic_mark_cancelled(self, booking_id: int, user_id: int) -> int:
        stmt = (
            update(Booking)
            .where(
                Booking.id == booking_id,
                Booking.user_id == user_id,
                Booking.status == "confirmed",
            )
            .values(status="cancelled")
        )
        result = self._session.execute(stmt)
        return int(result.rowcount or 0)
