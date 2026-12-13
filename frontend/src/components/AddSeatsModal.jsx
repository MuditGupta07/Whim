import { useEffect, useState } from "react";
import { PlusCircle, X } from "lucide-react";
import { apiRequest } from "../lib/api";

export function AddSeatsModal({ event, onClose, onUpdated }) {
  const [seatsInput, setSeatsInput] = useState("10");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setSeatsInput("10");
    setError("");
  }, [event?.id]);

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

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) {
      return;
    }

    setError("");
    const trimmed = String(seatsInput).trim();
    const parsed = Number(trimmed);

    if (
      !trimmed ||
      !Number.isInteger(parsed) ||
      parsed < 1 ||
      parsed > 1000000
    ) {
      setError("Please enter a whole number of at least 1 seat.");
      return;
    }

    setSubmitting(true);
    try {
      const updated = await apiRequest(`/api/events/${event.id}/add-seats`, {
        method: "POST",
        body: { seats: parsed },
      });
      onUpdated?.(updated);
    } catch (err) {
      setError(err.message || "Unable to add seats.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-midnight/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-seats-modal-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-graphite bg-surface shadow-2xl animate-fade-slide-up">
        <div className="flex items-start justify-between gap-4 border-b border-graphite px-6 py-4">
          <div>
            <p className="font-display text-[11px] font-semibold uppercase tracking-[0.18em] text-lime-electric">
              Capacity Boost
            </p>
            <h2
              id="add-seats-modal-title"
              className="mt-0.5 font-display text-xl font-bold text-cloud"
            >
              {event.name}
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

        <form onSubmit={handleSubmit} noValidate className="space-y-5 p-6">
          <div className="flex items-center justify-between rounded-xl border border-graphite bg-midnight px-4 py-3 text-sm">
            <span className="text-cloud/65">Current seats available</span>
            <span className="font-display text-lg font-bold text-lime-electric">
              {event.seats_available}
            </span>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-coral-pop/40 bg-coral-pop/10 px-4 py-3 text-sm text-coral-pop"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="seats-to-add"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-cloud/70"
            >
              Seats to add
            </label>
            <input
              id="seats-to-add"
              type="number"
              min="1"
              step="1"
              value={seatsInput}
              onChange={(e) => setSeatsInput(e.target.value)}
              placeholder="25"
              className="w-full rounded-xl border border-graphite bg-midnight px-3.5 py-2.5 text-sm text-cloud placeholder:text-cloud/35 focus:border-lime-electric focus:outline-none focus:ring-1 focus:ring-lime-electric transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-lime-electric px-4 py-3 font-display text-sm font-semibold text-midnight hover:bg-lime-electric/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 transition-all"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? "Adding seats..." : "Add Seats"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}

export default AddSeatsModal;
