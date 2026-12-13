import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Calendar, MapPin, Ticket } from "lucide-react";
import { apiRequest } from "../lib/api";
import {
  formatEventDateParts,
  formatPrice,
  isEventPast,
} from "../lib/format";

function BookingsSkeleton() {
  return (
    <div aria-label="Loading bookings" className="space-y-4">
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="h-36 rounded-2xl border border-graphite bg-surface p-6 animate-shimmer"
        />
      ))}
    </div>
  );
}

export function MyBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [confirmingId, setConfirmingId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");

    apiRequest("/api/bookings/me", { signal: controller.signal })
      .then((data) => {
        setBookings(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (err.name === "AbortError") {
          return;
        }
        setLoadError(err.message || "Unable to load your bookings.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, []);

  async function handleConfirmCancel(bookingId) {
    setActionError("");
    setCancellingId(bookingId);

    try {
      const updated = await apiRequest(`/api/bookings/${bookingId}/cancel`, {
        method: "POST",
      });
      setBookings((prev) =>
        prev.map((item) => (item.id === bookingId ? updated : item))
      );
      setConfirmingId(null);
    } catch (err) {
      setActionError(err.message || "Unable to cancel this booking.");
      setConfirmingId(null);
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-lime-electric">
            YOUR TICKET WALLET
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold text-cloud">
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-cloud/65">
            Passes lock in your ticket price at the moment you book.
          </p>
        </div>

        {!loading && !loadError && bookings.length > 0 && (
          <span className="font-display text-xs font-medium text-cloud/60">
            {bookings.length} {bookings.length === 1 ? "booking" : "bookings"}
          </span>
        )}
      </div>

      {loadError && (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-coral-pop/40 bg-coral-pop/10 px-5 py-4 text-sm text-coral-pop"
        >
          {loadError}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-coral-pop/40 bg-coral-pop/10 px-5 py-4 text-sm text-coral-pop"
        >
          {actionError}
        </div>
      )}

      {loading ? (
        <BookingsSkeleton />
      ) : !loadError && bookings.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-graphite bg-surface px-6 py-16 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-graphite bg-midnight text-lime-electric">
            <Ticket className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="font-display text-xl font-bold text-cloud">
            No bookings yet
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-cloud/65">
            Your upcoming passes will appear here as soon as you grab tickets.
          </p>
          <Link
            to="/events"
            className="mt-6 rounded-xl bg-lime-electric px-5 py-2.5 font-display text-sm font-semibold text-midnight hover:bg-lime-electric/90 transition-colors"
          >
            Discover Events
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const eventInfo = booking.event;
            const dateParts = formatEventDateParts(eventInfo.event_time);
            const bookedParts = formatEventDateParts(booking.booked_at);
            const past = isEventPast(eventInfo.event_time);
            const isConfirmed = booking.status === "confirmed";
            const canCancel = isConfirmed && !past;
            const isConfirming = confirmingId === booking.id;
            const isCancelling = cancellingId === booking.id;

            return (
              <article
                key={booking.id}
                className="overflow-hidden rounded-2xl border border-graphite bg-surface transition-colors hover:border-cloud/20"
              >
                <div className="flex flex-col md:flex-row">
                  <div className="flex items-center justify-between gap-4 border-b border-dashed border-graphite bg-midnight/60 px-6 py-4 md:w-36 md:flex-col md:justify-center md:border-b-0 md:border-r">
                    <div className="text-center leading-tight">
                      <p className="font-display text-xs font-semibold tracking-wider text-lime-electric">
                        {dateParts.weekday}
                      </p>
                      <p className="mt-0.5 font-display text-2xl font-bold text-cloud">
                        {dateParts.day}
                      </p>
                      <p className="mt-0.5 font-display text-xs font-medium tracking-wider text-cloud/65">
                        {dateParts.month}
                      </p>
                    </div>

                    <span className="rounded-md border border-graphite bg-surface px-2 py-0.5 font-mono text-[11px] text-cloud/65">
                      #{booking.id}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={[
                            "rounded-full border px-2.5 py-0.5 font-display text-xs font-semibold",
                            isConfirmed
                              ? "border-lime-electric/40 bg-lime-electric/15 text-lime-electric"
                              : "border-coral-pop/35 bg-coral-pop/10 text-coral-pop",
                          ].join(" ")}
                        >
                          {isConfirmed ? "Confirmed" : "Cancelled"}
                        </span>

                        <span className="rounded-full border border-graphite bg-midnight px-2.5 py-0.5 text-xs text-cloud/75">
                          {eventInfo.category}
                        </span>

                        <span className="font-mono text-[11px] text-cloud/50">
                          {eventInfo.event_code}
                        </span>
                      </div>

                      <h2 className="font-display text-xl font-bold text-cloud">
                        {eventInfo.name}
                      </h2>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-cloud/70">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin
                            className="h-3.5 w-3.5 text-cloud/45"
                            aria-hidden="true"
                          />
                          {eventInfo.venue}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar
                            className="h-3.5 w-3.5 text-cloud/45"
                            aria-hidden="true"
                          />
                          {dateParts.fullDateLabel} · {dateParts.timeLabel}
                        </span>
                      </div>

                      <p className="text-xs text-cloud/50">
                        Booked {bookedParts.fullDateLabel} ·{" "}
                        {formatPrice(booking.unit_price)} each
                      </p>
                    </div>

                    <div className="flex flex-col items-start gap-3 border-t border-graphite/70 pt-4 sm:items-end sm:border-t-0 sm:pt-0">
                      <div className="sm:text-right">
                        <p className="font-display text-2xl font-bold text-lime-electric">
                          {formatPrice(booking.total_price)}
                        </p>
                        <p className="text-xs text-cloud/65">
                          {booking.tickets}{" "}
                          {booking.tickets === 1 ? "ticket" : "tickets"}
                        </p>
                      </div>

                      {canCancel && (
                        <div>
                          {isConfirming ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={isCancelling}
                                onClick={() => handleConfirmCancel(booking.id)}
                                className="rounded-xl bg-coral-pop px-3.5 py-2 font-display text-xs font-semibold text-midnight hover:bg-coral-pop/90 disabled:opacity-60 transition-colors"
                              >
                                {isCancelling
                                  ? "Cancelling..."
                                  : "Confirm Cancel"}
                              </button>
                              <button
                                type="button"
                                disabled={isCancelling}
                                onClick={() => setConfirmingId(null)}
                                className="rounded-xl border border-graphite bg-midnight px-3.5 py-2 font-display text-xs font-medium text-cloud/80 hover:text-cloud disabled:opacity-60 transition-colors"
                              >
                                Keep Ticket
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setActionError("");
                                setConfirmingId(booking.id);
                              }}
                              className="rounded-xl border border-graphite bg-midnight px-4 py-2 font-display text-xs font-semibold text-cloud/85 hover:border-coral-pop/60 hover:text-coral-pop transition-colors"
                            >
                              Cancel Booking
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default MyBookingsPage;
