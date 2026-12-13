from collections.abc import Callable
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_clock, get_current_user, get_session, require_admin
from app.db.models import User
from app.schemas.booking import AddSeatsRequest, BookingCreate, BookingResponse
from app.schemas.event import EventResponse
from app.services.booking_service import book_tickets, cancel_booking, list_my_bookings
from app.services.event_service import add_seats

router = APIRouter(prefix="/api", tags=["bookings"])


@router.post(
    "/events/{event_id}/book",
    status_code=status.HTTP_201_CREATED,
    response_model=BookingResponse,
)
def book_event_endpoint(
    event_id: int,
    payload: BookingCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[Session, Depends(get_session)],
    clock: Annotated[Callable[[], datetime], Depends(get_clock)],
) -> BookingResponse:
    """Book tickets for an upcoming event."""
    booking = book_tickets(
        session,
        user_id=current_user.id,
        event_id=event_id,
        tickets=payload.tickets,
        now=clock(),
    )
    return BookingResponse.from_model(booking)


@router.post(
    "/events/{event_id}/add-seats",
    status_code=status.HTTP_200_OK,
    response_model=EventResponse,
)
def add_seats_endpoint(
    event_id: int,
    payload: AddSeatsRequest,
    _admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> EventResponse:
    """Add seats to an existing event (Admin only)."""
    event = add_seats(session, event_id=event_id, seats=payload.seats)
    return EventResponse.from_model(event)


@router.get(
    "/bookings/me",
    status_code=status.HTTP_200_OK,
    response_model=list[BookingResponse],
)
def my_bookings_endpoint(
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[Session, Depends(get_session)],
) -> list[BookingResponse]:
    """List the currently authenticated user's bookings."""
    bookings = list_my_bookings(session, user_id=current_user.id)
    return [BookingResponse.from_model(booking) for booking in bookings]


@router.post(
    "/bookings/{booking_id}/cancel",
    status_code=status.HTTP_200_OK,
    response_model=BookingResponse,
)
def cancel_booking_endpoint(
    booking_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[Session, Depends(get_session)],
    clock: Annotated[Callable[[], datetime], Depends(get_clock)],
) -> BookingResponse:
    """Cancel a confirmed booking owned by the caller before event start."""
    booking = cancel_booking(
        session,
        user_id=current_user.id,
        booking_id=booking_id,
        now=clock(),
    )
    return BookingResponse.from_model(booking)
