import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarX2, Sparkles } from "lucide-react";
import BookingModal from "../components/BookingModal.jsx";
import CategoryPills from "../components/CategoryPills.jsx";
import EventCard from "../components/EventCard.jsx";
import EventSkeleton from "../components/EventSkeleton.jsx";
import SearchFilterBar from "../components/SearchFilterBar.jsx";
import { apiRequest } from "../lib/api";
import { toUtcIso } from "../lib/format";

const INITIAL_FILTERS = {
  name: "",
  venue: "",
  minPrice: "",
  maxPrice: "",
  startDate: "",
  endDate: "",
  upcomingOnly: true,
};

function validateFilterRanges(filters) {
  const hasMin = filters.minPrice.trim() !== "";
  const hasMax = filters.maxPrice.trim() !== "";
  const minVal = hasMin ? Number(filters.minPrice) : null;
  const maxVal = hasMax ? Number(filters.maxPrice) : null;

  if ((hasMin && minVal < 0) || (hasMax && maxVal < 0)) {
    return "Prices cannot be negative.";
  }

  if (hasMin && hasMax && minVal > maxVal) {
    return "Minimum price cannot exceed maximum price.";
  }

  if (filters.startDate && filters.endDate) {
    const startMs = Date.parse(filters.startDate);
    const endMs = Date.parse(filters.endDate);
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && startMs > endMs) {
      return "Start date cannot be after end date.";
    }
  }

  return "";
}

function buildEventsEndpoint(category, filters) {
  const hasSearchFilters =
    category !== "All" ||
    filters.name.trim() !== "" ||
    filters.venue.trim() !== "" ||
    filters.minPrice.trim() !== "" ||
    filters.maxPrice.trim() !== "" ||
    filters.startDate !== "" ||
    filters.endDate !== "" ||
    !filters.upcomingOnly;

  if (!hasSearchFilters) {
    return "/api/events";
  }

  const params = new URLSearchParams();

  if (filters.name.trim()) {
    params.set("name", filters.name.trim());
  }
  if (filters.venue.trim()) {
    params.set("venue", filters.venue.trim());
  }
  if (category !== "All") {
    params.set("category", category);
  }
  if (filters.minPrice.trim()) {
    params.set("min_price", filters.minPrice.trim());
  }
  if (filters.maxPrice.trim()) {
    params.set("max_price", filters.maxPrice.trim());
  }
  if (filters.startDate) {
    params.set("start_date", toUtcIso(filters.startDate));
  }
  if (filters.endDate) {
    params.set("end_date", toUtcIso(filters.endDate));
  }
  if (filters.upcomingOnly) {
    params.set("upcoming_only", "true");
  }

  return `/api/events/search?${params.toString()}`;
}

export function EventsPage({ onSelectEvent }) {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [debouncedFilters, setDebouncedFilters] = useState(INITIAL_FILTERS);

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedEvent, setSelectedEvent] = useState(null);

  const validationError = useMemo(
    () => validateFilterRanges(filters),
    [filters]
  );

  const hasActiveFilters = useMemo(
    () =>
      selectedCategory !== "All" ||
      filters.name.trim() !== "" ||
      filters.venue.trim() !== "" ||
      filters.minPrice.trim() !== "" ||
      filters.maxPrice.trim() !== "" ||
      filters.startDate !== "" ||
      filters.endDate !== "" ||
      !filters.upcomingOnly,
    [selectedCategory, filters]
  );

  useEffect(() => {
    if (validationError) {
      return undefined;
    }

    const timerId = setTimeout(() => {
      setDebouncedFilters(filters);
    }, 250);

    return () => clearTimeout(timerId);
  }, [filters, validationError]);

  const fetchEvents = useCallback(
    async ({ silent = false, signal } = {}) => {
      if (validationError) {
        return;
      }

      if (!silent) {
        setLoading(true);
      }
      setError("");

      const endpoint = buildEventsEndpoint(selectedCategory, debouncedFilters);

      try {
        const data = await apiRequest(endpoint, { signal });
        const list = Array.isArray(data) ? data : [];
        setEvents(list);
        return list;
      } catch (err) {
        if (err.name === "AbortError") {
          return null;
        }
        setError(err.message || "Unable to load events. Please try again.");
        return null;
      } finally {
        if (!silent && !signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [selectedCategory, debouncedFilters, validationError]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchEvents({ signal: controller.signal });
    return () => controller.abort();
  }, [fetchEvents]);

  useEffect(() => {
    let activeController = null;

    function refreshSilently() {
      if (activeController) {
        activeController.abort();
      }
      activeController = new AbortController();
      fetchEvents({ silent: true, signal: activeController.signal });
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        refreshSilently();
      }
    }

    window.addEventListener("focus", refreshSilently);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("focus", refreshSilently);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (activeController) {
        activeController.abort();
      }
    };
  }, [fetchEvents]);

  function handleResetFilters() {
    setSelectedCategory("All");
    setFilters(INITIAL_FILTERS);
    setDebouncedFilters(INITIAL_FILTERS);
  }

  function handleBookClick(event) {
    setSelectedEvent(event);
    onSelectEvent?.(event);
  }

  async function handleBookingMutation(targetEvent) {
    const latest = await fetchEvents({ silent: true });
    if (!latest || !targetEvent) {
      return;
    }

    const refreshed = latest.find((item) => item.id === targetEvent.id);
    if (refreshed) {
      setSelectedEvent((current) =>
        current && current.id === refreshed.id ? refreshed : current
      );
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <section
        aria-label="Event discovery hero"
        className="relative overflow-hidden rounded-3xl border border-graphite bg-surface p-6 sm:p-10"
        style={{
          backgroundImage:
            "radial-gradient(circle at 15% 15%, rgba(197, 255, 74, 0.12), transparent 45%), radial-gradient(circle at 85% 20%, rgba(155, 123, 255, 0.16), transparent 50%)",
        }}
      >
        <div className="max-w-3xl">
          <p className="inline-flex items-center gap-2 font-display text-xs font-semibold uppercase tracking-[0.2em] text-lime-electric">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>YOUR NEXT ADVENTURE STARTS HERE</span>
          </p>

          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-cloud sm:text-5xl">
            No plans?{" "}
            <span className="relative inline-block">
              <span className="relative z-10">No problem.</span>
              <span
                aria-hidden="true"
                className="absolute bottom-1 left-0 right-0 h-2.5 rounded-full bg-lime-electric/30"
              />
            </span>
          </h1>

          <p className="mt-3 text-sm text-cloud/70 sm:text-base">
            Find your next main-character moment.
          </p>
        </div>

        <div className="mt-7 space-y-4">
          <SearchFilterBar
            filters={filters}
            onChange={setFilters}
            onReset={handleResetFilters}
            validationError={validationError}
            hasActiveFilters={hasActiveFilters}
          />

          <CategoryPills
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
          />
        </div>
      </section>

      <section aria-label="Upcoming events" className="mt-8">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-cloud">
            {selectedCategory === "All"
              ? "Upcoming Drops"
              : `${selectedCategory} Events`}
          </h2>
          {!loading && !error && (
            <span className="font-display text-xs font-medium text-cloud/60">
              {events.length} {events.length === 1 ? "event" : "events"}
            </span>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-2xl border border-coral-pop/40 bg-coral-pop/10 px-5 py-4 text-sm text-coral-pop"
          >
            {error}
          </div>
        )}

        {loading ? (
          <EventSkeleton />
        ) : events.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-graphite bg-surface px-6 py-16 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-graphite bg-midnight text-cloud/50">
              <CalendarX2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="font-display text-lg font-semibold text-cloud">
              No upcoming events found
            </h3>
            <p className="mt-1.5 max-w-sm text-sm text-cloud/60">
              {hasActiveFilters
                ? "Try clearing a filter or switching categories to see more drops."
                : "New drops are added regularly — check back soon."}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-5 rounded-xl bg-lime-electric px-4 py-2 font-display text-xs font-semibold text-midnight hover:bg-lime-electric/90 transition-colors"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div
            data-selected-event-id={selectedEvent?.id ?? ""}
            className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
          >
            {events.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                onBook={handleBookClick}
              />
            ))}
          </div>
        )}
      </section>

      <BookingModal
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onBooked={() => handleBookingMutation(selectedEvent)}
        onConflict={(_err, conflictEvent) =>
          handleBookingMutation(conflictEvent)
        }
      />
    </div>
  );
}

export default EventsPage;
