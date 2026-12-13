import { useEffect, useState } from "react";
import { Link, useInRouterContext } from "react-router-dom";
import {
  Calendar,
  CheckCircle2,
  MapPin,
  Minus,
  Plus,
  Ticket,
  X,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import {
  calculateSubtotalPaise,
  formatEventDateParts,
  formatPaise,
  formatPrice,
} from "../lib/format";

export function BookingModal({ event, onClose, onBooked, onConflict }) {
  const inRouter = useInRouterContext();
  const [tickets, setTickets] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmedBooking, setConfirmedBooking] = useState(null);

  useEffect(() => {
    setTickets(1);
    setError("");
    setConfirmedBooking(null);
  }, [event?.id]);

  useEffect(() => {
    if (event && event.seats_available >= 1) {
      setTickets((prev) => Math.min(prev, event.seats_available));
    }
  }, [event, event?.seats_available]);

  useEffect(() => {
    if (!event) {
      return undefined;
    }

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        onClose?.();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [event, onClose]);

  if (!event) {
    return null;
  }

  const dateParts = formatEventDateParts(event.event_time);
  const subtotalPaise = calculateSubtotalPaise(event.ticket_price, tickets);
  const maxSeats = Math.max(0, event.seats_available);

  async function handleConfirmBooking() {
    if (submitting || maxSeats < 1) {
      return;
    }

    setError("");
    setSubmitting(true);

    try {
      const booking = await apiRequest(`/api/events/${event.id}/book`, {
        method: "POST",
        body: { tickets },
      });
      setConfirmedBooking(booking);
      onBooked?.(booking);
    } catch (err) {
      setError(err.message || "Unable to complete booking.");
      if (err.status === 409) {
        onConflict?.(err, event);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const bookingsLinkClass =
    "flex-1 rounded-xl border border-graphite bg-midnight px-4 py-3 text-center font-display text-sm font-semibold text-cloud hover:border-lime-electric/60 hover:text-lime-electric transition-colors";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-midnight/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-graphite bg-surface shadow-2xl animate-fade-slide-up">
        <div className="flex items-start justify-between gap-4 border-b border-graphite px-6 py-5">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-lime-electric">
              {event.event_code}
            </span>
            <h2
              id="booking-modal-title"
              className="mt-1 font-display text-xl font-bold text-cloud"
            >
              {event.name}
            </h2>
          </div>

          {!confirmedBooking && (
            <button
              type="button"
              aria-label="Close modal"
              onClick={onClose}
              className="rounded-lg border border-graphite bg-midnight p-1.5 text-cloud/70 hover:border-cloud/30 hover:text-cloud transition-colors"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {confirmedBooking ? (
          <div className="p-6">
            <div className="rounded-2xl border border-graphite bg-midnight p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-lime-electric/40 bg-lime-electric/15 px-3 py-1 font-display text-xs font-semibold text-lime-electric">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Confirmed</span>
                </span>
                <span className="font-mono text-xs text-cloud/60">
                  Pass #{confirmedBooking.id}
                </span>
              </div>

              <div className="mt-4 space-y-2 text-sm text-cloud/80">
                <p className="flex items-center gap-2">
                  <MapPin
                    className="h-4 w-4 shrink-0 text-cloud/45"
                    aria-hidden="true"
                  />
                  <span>{confirmedBooking.event?.venue ?? event.venue}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Calendar
                    className="h-4 w-4 shrink-0 text-cloud/45"
                    aria-hidden="true"
                  />
                  <span>
                    {dateParts.fullDateLabel} · {dateParts.timeLabel}
                  </span>
                </p>
              </div>

              <div className="my-5 border-t border-dashed border-graphite" />

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-wider text-cloud/55">
                    Tickets
                  </p>
                  <p className="mt-0.5 font-display text-lg font-bold text-cloud">
                    {confirmedBooking.tickets}{" "}
                    {confirmedBooking.tickets === 1 ? "ticket" : "tickets"}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-xs uppercase tracking-wider text-cloud/55">
                    Total Paid
                  </p>
                  <p className="mt-0.5 font-display text-xl font-bold text-lime-electric">
                    {formatPrice(confirmedBooking.total_price)}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
              {inRouter ? (
                <Link
                  to="/bookings"
                  onClick={onClose}
                  className={bookingsLinkClass}
                >
                  View My Bookings
                </Link>
              ) : (
                <a
                  href="/bookings"
                  onClick={onClose}
                  className={bookingsLinkClass}
                >
                  View My Bookings
                </a>
              )}

              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl bg-lime-electric px-4 py-3 font-display text-sm font-semibold text-midnight hover:bg-lime-electric/90 transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-5">
            <div className="space-y-2 rounded-xl border border-graphite bg-midnight p-4 text-sm">
              <p className="flex items-center gap-2 text-cloud/85">
                <MapPin
                  className="h-4 w-4 shrink-0 text-cloud/45"
                  aria-hidden="true"
                />
                <span>{event.venue}</span>
              </p>
              <p className="flex items-center gap-2 text-cloud/70">
                <Calendar
                  className="h-4 w-4 shrink-0 text-cloud/45"
                  aria-hidden="true"
                />
                <span>
                  {dateParts.fullDateLabel} · {dateParts.timeLabel}
                </span>
              </p>
              <div className="flex items-center justify-between pt-2 border-t border-graphite/70 text-xs">
                <span className="text-cloud/60">
                  Unit price:{" "}
                  <strong className="font-display text-cloud">
                    {formatPrice(event.ticket_price)}
                  </strong>
                </span>
                <span className="font-display font-medium text-lime-electric">
                  {event.seats_available} seats available
                </span>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-coral-pop/40 bg-coral-pop/10 px-4 py-3 text-sm text-coral-pop"
              >
                {error}
              </div>
            )}

            <div className="flex items-center justify-between rounded-xl border border-graphite bg-midnight px-4 py-3">
              <div className="flex items-center gap-2">
                <Ticket
                  className="h-4 w-4 text-lime-electric"
                  aria-hidden="true"
                />
                <span className="font-display text-sm font-semibold text-cloud">
                  Quantity
                </span>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Decrease tickets"
                  disabled={tickets <= 1 || submitting}
                  onClick={() => setTickets((prev) => Math.max(1, prev - 1))}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-graphite bg-surface text-cloud hover:border-lime-electric/60 disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>

                <span
                  aria-live="polite"
                  className="min-w-[2ch] text-center font-display text-base font-bold text-cloud"
                >
                  {tickets}
                </span>

                <button
                  type="button"
                  aria-label="Increase tickets"
                  disabled={tickets >= maxSeats || submitting}
                  onClick={() =>
                    setTickets((prev) => Math.min(maxSeats, prev + 1))
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-graphite bg-surface text-cloud hover:border-lime-electric/60 disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-graphite pt-4">
              <span className="text-sm text-cloud/70">Total</span>
              <span className="font-display text-2xl font-bold text-lime-electric">
                {formatPaise(subtotalPaise)}
              </span>
            </div>

            <button
              type="button"
              disabled={submitting || maxSeats < 1}
              onClick={handleConfirmBooking}
              className="w-full rounded-xl bg-lime-electric px-4 py-3 font-display text-sm font-semibold text-midnight hover:bg-lime-electric/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 transition-all"
            >
              {submitting ? "Confirming..." : "Confirm Booking"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default BookingModal;
