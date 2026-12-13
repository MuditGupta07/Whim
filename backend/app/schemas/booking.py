from datetime import datetime

from pydantic import BaseModel, Field, StrictInt

from app.core.clock import ensure_utc
from app.db.models import Booking
from app.db.money import from_minor_units

MAX_TICKETS_PER_REQUEST = 1_000_000


class BookingCreate(BaseModel):
    """Payload for booking tickets for an event."""

    tickets: StrictInt = Field(ge=1, le=MAX_TICKETS_PER_REQUEST)


class AddSeatsRequest(BaseModel):
    """Payload for adding available seats to an event."""

    seats: StrictInt = Field(ge=1, le=MAX_TICKETS_PER_REQUEST)


class BookingEventSummary(BaseModel):
    """Embedded event metadata returned alongside a booking."""

    id: int
    event_code: str
    name: str
    venue: str
    category: str
    event_time: datetime


class BookingResponse(BaseModel):
    """Serialized booking snapshot returned by the API."""

    id: int
    user_id: int
    event_id: int
    tickets: int
    unit_price: str
    total_price: str
    booked_at: datetime
    status: str
    event: BookingEventSummary

    @classmethod
    def from_model(cls, booking: Booking) -> "BookingResponse":
        return cls(
            id=booking.id,
            user_id=booking.user_id,
            event_id=booking.event_id,
            tickets=booking.tickets,
            unit_price=f"{from_minor_units(booking.unit_price_paise):.2f}",
            total_price=f"{from_minor_units(booking.total_price_paise):.2f}",
            booked_at=ensure_utc(booking.booked_at),
            status=booking.status,
            event=BookingEventSummary(
                id=booking.event.id,
                event_code=booking.event.event_code,
                name=booking.event.name,
                venue=booking.event.venue,
                category=booking.event.category,
                event_time=ensure_utc(booking.event.event_time),
            ),
        )
