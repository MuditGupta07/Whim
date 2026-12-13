from datetime import datetime
from decimal import Decimal
from typing import Annotated, Any

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    StrictInt,
    field_validator,
)

from app.core.clock import ensure_utc
from app.db.models import Event
from app.db.money import from_minor_units, to_minor_units

MAX_TICKET_PRICE = Decimal("10000000.00")
MAX_SEATS = 1_000_000


def _reject_bool_before(value: Any) -> Any:
    # Pydantic converts ValueError (not TypeError) into a 422 ValidationError.
    if value is True or value is False:
        raise ValueError("Boolean is not valid for monetary amount")
    return value


def _validate_rupee_amount(value: Decimal) -> Decimal:
    try:
        to_minor_units(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(str(exc)) from exc
    if value > MAX_TICKET_PRICE:
        raise ValueError(f"Amount must not exceed {MAX_TICKET_PRICE}")
    return value


RupeeAmount = Annotated[
    Decimal,
    BeforeValidator(_reject_bool_before),
    AfterValidator(_validate_rupee_amount),
]


def _strip_non_empty(value: str, field_label: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{field_label} cannot be blank")
    return cleaned


class EventBase(BaseModel):
    """Shared validation contract for creating and updating events."""

    event_code: str
    name: str
    venue: str
    category: str
    event_time: datetime
    ticket_price: RupeeAmount

    @field_validator("event_code")
    @classmethod
    def normalize_event_code(cls, value: str) -> str:
        return _strip_non_empty(value, "event_code").upper()

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return _strip_non_empty(value, "name")

    @field_validator("venue")
    @classmethod
    def validate_venue(cls, value: str) -> str:
        return _strip_non_empty(value, "venue")

    @field_validator("category")
    @classmethod
    def validate_category(cls, value: str) -> str:
        return _strip_non_empty(value, "category")

    @field_validator("event_time", mode="after")
    @classmethod
    def normalize_event_time(cls, value: datetime) -> datetime:
        return ensure_utc(value)


class EventCreate(EventBase):
    """Payload for creating a new event."""

    seats_available: StrictInt = Field(ge=0, le=MAX_SEATS)


class EventUpdate(EventBase):
    """Payload for updating an existing event (seats_available is managed separately)."""

    model_config = ConfigDict(extra="forbid")


class EventResponse(BaseModel):
    """Serialized event representation returned by the API."""

    id: int
    event_code: str
    name: str
    venue: str
    category: str
    event_time: datetime
    ticket_price: str
    seats_available: int
    created_at: datetime

    @classmethod
    def from_model(cls, event: Event) -> "EventResponse":
        return cls(
            id=event.id,
            event_code=event.event_code,
            name=event.name,
            venue=event.venue,
            category=event.category,
            event_time=ensure_utc(event.event_time),
            ticket_price=f"{from_minor_units(event.ticket_price_paise):.2f}",
            seats_available=event.seats_available,
            created_at=ensure_utc(event.created_at),
        )
