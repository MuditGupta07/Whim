import { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, PlusCircle, Trash2 } from "lucide-react";
import AddSeatsModal from "../components/AddSeatsModal.jsx";
import AdminEventModal from "../components/AdminEventModal.jsx";
import { apiRequest } from "../lib/api";
import {
  formatEventDateParts,
  formatPrice,
  isEventPast,
} from "../lib/format";

function AdminSkeleton() {
  return (
    <div aria-label="Loading admin events" className="space-y-3">
      {[0, 1, 2, 3].map((index) => (
        <div
          key={index}
          className="h-20 rounded-2xl border border-graphite bg-surface animate-shimmer"
        />
      ))}
    </div>
  );
}

function getEventStatus(event) {
  if (isEventPast(event.event_time)) {
    return {
      label: "Past",
      pillClass: "border-graphite bg-midnight text-cloud/60",
    };
  }
  if (event.seats_available === 0) {
    return {
      label: "Sold Out",
      pillClass: "border-coral-pop/40 bg-coral-pop/10 text-coral-pop",
    };
  }
  return {
    label: "Upcoming",
    pillClass: "border-lime-electric/40 bg-lime-electric/15 text-lime-electric",
  };
}

export function AdminDashboardPage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [seatsTargetEvent, setSeatsTargetEvent] = useState(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");

    apiRequest("/api/events?include_past=true", { signal: controller.signal })
      .then((data) => {
        setEvents(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (err.name === "AbortError") {
          return;
        }
        setLoadError(err.message || "Unable to load events.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, []);

  const metrics = useMemo(() => {
    let activeCount = 0;
    let completedCount = 0;
    let totalSeats = 0;

    for (const ev of events) {
      if (isEventPast(ev.event_time)) {
        completedCount += 1;
      } else {
        activeCount += 1;
      }
      totalSeats += ev.seats_available;
    }

    return {
      total: events.length,
      activeCount,
      completedCount,
      totalSeats,
    };
  }, [events]);

  function openCreateModal() {
    setActionError("");
    setEditingEvent(null);
    setEventModalOpen(true);
  }

  function openEditModal(event) {
    setActionError("");
    setEditingEvent(event);
    setEventModalOpen(true);
  }

  function handleEventSaved(savedEvent) {
    setEvents((prev) => {
      const exists = prev.some((item) => item.id === savedEvent.id);
      const next = exists
        ? prev.map((item) => (item.id === savedEvent.id ? savedEvent : item))
        : [...prev, savedEvent];
      return [...next].sort(
        (a, b) => Date.parse(a.event_time) - Date.parse(b.event_time)
      );
    });
    setEventModalOpen(false);
    setEditingEvent(null);
  }

  function handleSeatsUpdated(updatedEvent) {
    setEvents((prev) =>
      prev.map((item) => (item.id === updatedEvent.id ? updatedEvent : item))
    );
    setSeatsTargetEvent(null);
  }

  async function handleConfirmDelete(eventId) {
    setActionError("");
    setDeletingId(eventId);

    try {
      await apiRequest(`/api/events/${eventId}`, { method: "DELETE" });
      setEvents((prev) => prev.filter((item) => item.id !== eventId));
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(err.message || "Unable to delete event.");
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-lime-electric">
            ADMIN STUDIO
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold text-cloud">
            Manage Events
          </h1>
          <p className="mt-1 text-sm text-cloud/65">
            Create drops, adjust capacity, and keep live availability accurate.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-lime-electric px-4 py-2.5 font-display text-sm font-semibold text-midnight hover:bg-lime-electric/90 active:scale-[0.99] transition-all"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Create Event</span>
        </button>
      </div>

      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-graphite bg-surface p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-cloud/55">
            Total Events
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-cloud">
            {metrics.total}
          </p>
        </div>
        <div className="rounded-2xl border border-graphite bg-surface p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-cloud/55">
            Active Events
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-lime-electric">
            {metrics.activeCount}
          </p>
        </div>
        <div className="rounded-2xl border border-graphite bg-surface p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-cloud/55">
            Completed
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-cloud/75">
            {metrics.completedCount}
          </p>
        </div>
        <div className="rounded-2xl border border-graphite bg-surface p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-cloud/55">
            Open Seats
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-ultraviolet">
            {metrics.totalSeats}
          </p>
        </div>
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
        <AdminSkeleton />
      ) : !loadError && events.length === 0 ? (
        <div className="rounded-2xl border border-graphite bg-surface p-12 text-center">
          <h2 className="font-display text-lg font-semibold text-cloud">
            No events created yet
          </h2>
          <p className="mt-1.5 text-sm text-cloud/60">
            Launch your first event drop to start accepting bookings.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-5 rounded-xl bg-lime-electric px-4 py-2.5 font-display text-sm font-semibold text-midnight hover:bg-lime-electric/90 transition-colors"
          >
            Create Event
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-graphite bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-graphite bg-midnight/60 text-xs font-medium uppercase tracking-wider text-cloud/55">
                <tr>
                  <th className="px-5 py-3.5">Event</th>
                  <th className="px-4 py-3.5">Code</th>
                  <th className="px-4 py-3.5">When</th>
                  <th className="px-4 py-3.5">Price</th>
                  <th className="px-4 py-3.5">Seats</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-graphite/70">
                {events.map((event) => {
                  const dateParts = formatEventDateParts(event.event_time);
                  const status = getEventStatus(event);
                  const isConfirming = confirmDeleteId === event.id;
                  const isDeleting = deletingId === event.id;

                  return (
                    <tr
                      key={event.id}
                      className="transition-colors hover:bg-midnight/40"
                    >
                      <td className="px-5 py-4">
                        <p className="font-display font-semibold text-cloud">
                          {event.name}
                        </p>
                        <p className="mt-0.5 text-xs text-cloud/60">
                          {event.venue} · {event.category}
                        </p>
                      </td>

                      <td className="px-4 py-4 font-mono text-xs text-cloud/75">
                        {event.event_code}
                      </td>

                      <td className="px-4 py-4 text-xs text-cloud/75">
                        <p>{dateParts.fullDateLabel}</p>
                        <p className="mt-0.5 text-cloud/50">
                          {dateParts.timeLabel}
                        </p>
                      </td>

                      <td className="px-4 py-4 font-display font-semibold text-lime-electric">
                        {formatPrice(event.ticket_price)}
                      </td>

                      <td className="px-4 py-4 font-display font-semibold text-cloud">
                        {event.seats_available}
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 font-display text-xs font-semibold ${status.pillClass}`}
                        >
                          {status.label}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleConfirmDelete(event.id)}
                              className="rounded-lg bg-coral-pop px-3 py-1.5 font-display text-xs font-semibold text-midnight hover:bg-coral-pop/90 disabled:opacity-60 transition-colors"
                            >
                              {isDeleting ? "Deleting..." : "Confirm Delete"}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-graphite bg-midnight px-3 py-1.5 font-display text-xs font-medium text-cloud/75 hover:text-cloud disabled:opacity-60 transition-colors"
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(event)}
                              className="inline-flex items-center gap-1 rounded-lg border border-graphite bg-midnight px-2.5 py-1.5 text-xs font-medium text-cloud/85 hover:border-lime-electric/60 hover:text-lime-electric transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionError("");
                                setSeatsTargetEvent(event);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-graphite bg-midnight px-2.5 py-1.5 text-xs font-medium text-cloud/85 hover:border-ultraviolet/60 hover:text-ultraviolet transition-colors"
                            >
                              <PlusCircle
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Add Seats</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionError("");
                                setConfirmDeleteId(event.id);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-graphite bg-midnight px-2.5 py-1.5 text-xs font-medium text-cloud/85 hover:border-coral-pop/60 hover:text-coral-pop transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <AdminEventModal
        isOpen={eventModalOpen}
        event={editingEvent}
        onClose={() => {
          setEventModalOpen(false);
          setEditingEvent(null);
        }}
        onSaved={handleEventSaved}
      />

      <AddSeatsModal
        event={seatsTargetEvent}
        onClose={() => setSeatsTargetEvent(null)}
        onUpdated={handleSeatsUpdated}
      />
    </div>
  );
}

export default AdminDashboardPage;
