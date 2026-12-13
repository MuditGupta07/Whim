from collections.abc import Callable
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_clock, get_current_user, get_session, require_admin
from app.db.models import User
from app.db.money import to_minor_units
from app.schemas.event import EventCreate, EventResponse, EventUpdate, RupeeAmount
from app.services.event_service import (
    create_event,
    delete_event,
    list_events,
    search_events,
    update_event,
)

router = APIRouter(prefix="/api/events", tags=["events"])


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=EventResponse,
)
def create_event_endpoint(
    payload: EventCreate,
    _admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> EventResponse:
    """Create a new event (Admin only)."""
    event = create_event(session, payload)
    return EventResponse.from_model(event)


@router.get(
    "",
    status_code=status.HTTP_200_OK,
    response_model=list[EventResponse],
)
def list_events_endpoint(
    _current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[Session, Depends(get_session)],
    clock: Annotated[Callable[[], datetime], Depends(get_clock)],
    include_past: bool = False,
) -> list[EventResponse]:
    """List upcoming events, or all events when include_past=true."""
    events = list_events(session, now=clock(), include_past=include_past)
    return [EventResponse.from_model(event) for event in events]


@router.get(
    "/search",
    status_code=status.HTTP_200_OK,
    response_model=list[EventResponse],
)
def search_events_endpoint(
    _current_user: Annotated[User, Depends(get_current_user)],
    session: Annotated[Session, Depends(get_session)],
    clock: Annotated[Callable[[], datetime], Depends(get_clock)],
    name: str | None = None,
    venue: str | None = None,
    category: str | None = None,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    min_price: RupeeAmount | None = None,
    max_price: RupeeAmount | None = None,
    upcoming_only: bool = False,
) -> list[EventResponse]:
    """Search and filter events across metadata, date range, and price range."""
    min_price_paise = to_minor_units(min_price) if min_price is not None else None
    max_price_paise = to_minor_units(max_price) if max_price is not None else None

    events = search_events(
        session,
        now=clock(),
        name=name,
        venue=venue,
        category=category,
        start_date=start_date,
        end_date=end_date,
        min_price_paise=min_price_paise,
        max_price_paise=max_price_paise,
        upcoming_only=upcoming_only,
    )
    return [EventResponse.from_model(event) for event in events]


@router.put(
    "/{event_id}",
    status_code=status.HTTP_200_OK,
    response_model=EventResponse,
)
def update_event_endpoint(
    event_id: int,
    payload: EventUpdate,
    _admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> EventResponse:
    """Update an existing event (Admin only)."""
    event = update_event(session, event_id, payload)
    return EventResponse.from_model(event)


@router.delete(
    "/{event_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def delete_event_endpoint(
    event_id: int,
    _admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> Response:
    """Delete an unbooked event (Admin only)."""
    delete_event(session, event_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
