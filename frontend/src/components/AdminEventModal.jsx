import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { apiRequest } from "../lib/api";
import {
  decimalStringToPaise,
  toLocalDateTimeInput,
  toUtcIso,
} from "../lib/format";

const DEFAULT_CATEGORIES = [
  "Music",
  "Comedy",
  "Arts & Culture",
  "Food & Drink",
  "Sports",
  "Workshops",
];

function createInitialForm(event) {
  if (!event) {
    return {
      event_code: "",
      name: "",
      venue: "",
      category: "Music",
      event_time: "",
      ticket_price: "",
      seats_available: "",
    };
  }

  return {
    event_code: event.event_code || "",
    name: event.name || "",
    venue: event.venue || "",
    category: event.category || "Music",
    event_time: event.event_time ? toLocalDateTimeInput(event.event_time) : "",
    ticket_price: event.ticket_price ?? "",
    seats_available: "",
  };
}

export function AdminEventModal({
  isOpen = true,
  event = null,
  onClose,
  onSaved,
}) {
  const isEdit = Boolean(event);
  const [form, setForm] = useState(() => createInitialForm(event));
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setForm(createInitialForm(event));
    setError("");
  }, [event, isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        onClose?.();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const categoryOptions = DEFAULT_CATEGORIES.includes(form.category)
    ? DEFAULT_CATEGORIES
    : [form.category, ...DEFAULT_CATEGORIES];

  function handleChange(field) {
    return (e) => {
      setForm((prev) => ({
        ...prev,
        [field]: e.target.value,
      }));
    };
  }

  function validateForm() {
    if (!form.event_code.trim()) {
      return "Event code is required.";
    }
    if (!form.name.trim()) {
      return "Event name is required.";
    }
    if (!form.venue.trim()) {
      return "Venue is required.";
    }
    if (!form.category.trim()) {
      return "Category is required.";
    }
    if (!form.event_time) {
      return "Event date and time are required.";
    }
    try {
      decimalStringToPaise(String(form.ticket_price));
    } catch {
      return "Ticket price must be a valid non-negative amount (up to 2 decimal places).";
    }

    if (!isEdit) {
      const seatsRaw = String(form.seats_available).trim();
      const seatsNum = Number(seatsRaw);
      if (
        !seatsRaw ||
        !Number.isInteger(seatsNum) ||
        seatsNum < 0 ||
        seatsNum > 1000000
      ) {
        return "Seats available must be a whole number between 0 and 1,000,000.";
      }
    }

    return "";
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) {
      return;
    }

    setError("");
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    const payload = {
      event_code: form.event_code.trim().toUpperCase(),
      name: form.name.trim(),
      venue: form.venue.trim(),
      category: form.category.trim(),
      event_time: toUtcIso(form.event_time),
      ticket_price: String(form.ticket_price).trim(),
    };

    if (!isEdit) {
      payload.seats_available = Number(String(form.seats_available).trim());
    }

    setSubmitting(true);
    try {
      const saved = isEdit
        ? await apiRequest(`/api/events/${event.id}`, {
            method: "PUT",
            body: payload,
          })
        : await apiRequest("/api/events", {
            method: "POST",
            body: payload,
          });
      onSaved?.(saved);
    } catch (err) {
      setError(err.message || "Unable to save event.");
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-graphite bg-midnight px-3.5 py-2.5 text-sm text-cloud placeholder:text-cloud/35 focus:border-lime-electric focus:outline-none focus:ring-1 focus:ring-lime-electric transition-colors";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-midnight/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-event-modal-title"
    >
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-graphite bg-surface shadow-2xl animate-fade-slide-up">
        <div className="flex items-center justify-between gap-4 border-b border-graphite px-6 py-4">
          <div>
            <p className="font-display text-[11px] font-semibold uppercase tracking-[0.18em] text-lime-electric">
              {isEdit ? "Edit Event" : "New Drop"}
            </p>
            <h2
              id="admin-event-modal-title"
              className="mt-0.5 font-display text-xl font-bold text-cloud"
            >
              {isEdit ? event.name : "Create Event"}
            </h2>
          </div>

          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="rounded-lg border border-graphite bg-midnight p-1.5 text-cloud/70 hover:border-cloud/30 hover:text-cloud transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4 p-6">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-coral-pop/40 bg-coral-pop/10 px-4 py-3 text-sm text-coral-pop"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="event-code"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-cloud/70"
              >
                Event Code
              </label>
              <input
                id="event-code"
                type="text"
                value={form.event_code}
                onChange={handleChange("event_code")}
                placeholder="JAZZ-01"
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="event-category"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-cloud/70"
              >
                Category
              </label>
              <select
                id="event-category"
                value={form.category}
                onChange={handleChange("category")}
                className={inputClass}
              >
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="event-name"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-cloud/70"
            >
              Event Name
            </label>
            <input
              id="event-name"
              type="text"
              value={form.name}
              onChange={handleChange("name")}
              placeholder="Midnight Jazz Session"
              className={inputClass}
            />
          </div>

          <div>
            <label
              htmlFor="event-venue"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-cloud/70"
            >
              Venue
            </label>
            <input
              id="event-venue"
              type="text"
              value={form.venue}
              onChange={handleChange("venue")}
              placeholder="Blue Note Rooftop"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="event-time"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-cloud/70"
              >
                Date &amp; Time
              </label>
              <input
                id="event-time"
                type="datetime-local"
                value={form.event_time}
                onChange={handleChange("event_time")}
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="event-price"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-cloud/70"
              >
                Ticket Price (₹)
              </label>
              <input
                id="event-price"
                type="number"
                min="0"
                step="0.01"
                value={form.ticket_price}
                onChange={handleChange("ticket_price")}
                placeholder="499.50"
                className={inputClass}
              />
            </div>
          </div>

          {!isEdit && (
            <div>
              <label
                htmlFor="event-seats"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-cloud/70"
              >
                Seats Available
              </label>
              <input
                id="event-seats"
                type="number"
                min="0"
                step="1"
                value={form.seats_available}
                onChange={handleChange("seats_available")}
                placeholder="100"
                className={inputClass}
              />
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-lime-electric px-4 py-3 font-display text-sm font-semibold text-midnight hover:bg-lime-electric/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 transition-all"
            >
              {submitting
                ? isEdit
                  ? "Saving..."
                  : "Creating..."
                : isEdit
                  ? "Save Changes"
                  : "Create Event"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default AdminEventModal;
