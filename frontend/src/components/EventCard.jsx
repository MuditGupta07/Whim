import {
  Laugh,
  MapPin,
  Music,
  Palette,
  Sparkles,
  Trophy,
  Utensils,
  Wrench,
} from "lucide-react";
import {
  formatEventDateParts,
  formatPrice,
  isEventPast,
} from "../lib/format";

const CATEGORY_ART_THEMES = {
  Music: {
    Icon: Music,
    accentClass: "text-lime-electric",
    pillClass: "border-lime-electric/40 bg-lime-electric/15 text-lime-electric",
    gradient:
      "radial-gradient(circle at 20% 20%, rgba(197, 255, 74, 0.24), transparent 58%), radial-gradient(circle at 85% 80%, rgba(155, 123, 255, 0.26), transparent 60%), linear-gradient(135deg, #16161e 0%, #101014 100%)",
  },
  Comedy: {
    Icon: Laugh,
    accentClass: "text-coral-pop",
    pillClass: "border-coral-pop/40 bg-coral-pop/15 text-coral-pop",
    gradient:
      "radial-gradient(circle at 25% 25%, rgba(255, 107, 117, 0.28), transparent 58%), radial-gradient(circle at 80% 80%, rgba(197, 255, 74, 0.16), transparent 58%), linear-gradient(135deg, #1b151a 0%, #101014 100%)",
  },
  "Arts & Culture": {
    Icon: Palette,
    accentClass: "text-ultraviolet",
    pillClass: "border-ultraviolet/40 bg-ultraviolet/15 text-ultraviolet",
    gradient:
      "radial-gradient(circle at 20% 25%, rgba(155, 123, 255, 0.30), transparent 60%), radial-gradient(circle at 85% 75%, rgba(255, 107, 117, 0.18), transparent 55%), linear-gradient(135deg, #171522 0%, #101014 100%)",
  },
  "Food & Drink": {
    Icon: Utensils,
    accentClass: "text-lime-electric",
    pillClass: "border-lime-electric/40 bg-lime-electric/15 text-lime-electric",
    gradient:
      "radial-gradient(circle at 30% 20%, rgba(197, 255, 74, 0.20), transparent 58%), radial-gradient(circle at 80% 75%, rgba(255, 107, 117, 0.22), transparent 58%), linear-gradient(135deg, #1a1816 0%, #101014 100%)",
  },
  Sports: {
    Icon: Trophy,
    accentClass: "text-lime-electric",
    pillClass: "border-lime-electric/40 bg-lime-electric/15 text-lime-electric",
    gradient:
      "radial-gradient(circle at 75% 20%, rgba(197, 255, 74, 0.25), transparent 55%), radial-gradient(circle at 20% 80%, rgba(155, 123, 255, 0.22), transparent 58%), linear-gradient(135deg, #141918 0%, #101014 100%)",
  },
  Workshops: {
    Icon: Wrench,
    accentClass: "text-ultraviolet",
    pillClass: "border-ultraviolet/40 bg-ultraviolet/15 text-ultraviolet",
    gradient:
      "radial-gradient(circle at 75% 25%, rgba(155, 123, 255, 0.26), transparent 58%), radial-gradient(circle at 20% 80%, rgba(197, 255, 74, 0.18), transparent 58%), linear-gradient(135deg, #161620 0%, #101014 100%)",
  },
  default: {
    Icon: Sparkles,
    accentClass: "text-lime-electric",
    pillClass: "border-graphite bg-surface text-cloud/85",
    gradient:
      "radial-gradient(circle at 25% 25%, rgba(155, 123, 255, 0.22), transparent 58%), radial-gradient(circle at 80% 75%, rgba(197, 255, 74, 0.16), transparent 58%), linear-gradient(135deg, #18181f 0%, #101014 100%)",
  },
};

export function EventCard({ event, onBook, nowMs }) {
  const art = CATEGORY_ART_THEMES[event.category] || CATEGORY_ART_THEMES.default;
  const CategoryIcon = art.Icon;
  const dateParts = formatEventDateParts(event.event_time);
  const past = isEventPast(event.event_time, nowMs);
  const soldOut = event.seats_available === 0;
  const lowSeats = !past && !soldOut && event.seats_available <= 10;
  const disabled = past || soldOut;

  let statusLabel = null;
  if (past) {
    statusLabel = "Ended";
  } else if (soldOut) {
    statusLabel = "Sold Out";
  }

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-graphite bg-surface transition-colors hover:border-cloud/25">
      <div className="relative h-40 overflow-hidden border-b border-graphite">
        <div
          className="absolute inset-0 transition-transform duration-500 group-hover:scale-105"
          style={{ backgroundImage: art.gradient }}
        >
          <svg
            viewBox="0 0 320 160"
            fill="none"
            className="h-full w-full opacity-25"
            aria-hidden="true"
          >
            <circle
              cx="256"
              cy="44"
              r="58"
              stroke="currentColor"
              strokeWidth="1"
              className="text-cloud/30"
            />
            <circle
              cx="256"
              cy="44"
              r="34"
              stroke="currentColor"
              strokeDasharray="4 4"
              strokeWidth="1"
              className={art.accentClass}
            />
            <path
              d="M0 132 Q 95 96 190 128 T 320 112"
              stroke="currentColor"
              strokeWidth="1.2"
              className={art.accentClass}
            />
          </svg>
        </div>

        <div className="relative z-10 flex h-full flex-col justify-between p-4">
          <div className="flex items-start justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${art.pillClass}`}
            >
              <CategoryIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{event.category}</span>
            </span>

            <div className="flex flex-col items-center rounded-xl border border-graphite bg-midnight/90 px-2.5 py-1.5 text-center leading-none">
              <span className="font-display text-[10px] font-semibold tracking-wider text-lime-electric">
                {dateParts.weekday}
              </span>
              <span className="mt-0.5 font-display text-base font-bold text-cloud">
                {dateParts.day}
              </span>
              <span className="mt-0.5 font-display text-[10px] font-medium tracking-wider text-cloud/65">
                {dateParts.month}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="rounded-md bg-midnight/80 px-2 py-0.5 font-mono text-[11px] tracking-wider text-cloud/60">
              {event.event_code}
            </span>

            {statusLabel && (
              <span className="rounded-full border border-coral-pop/40 bg-coral-pop/15 px-2.5 py-0.5 font-display text-[11px] font-semibold uppercase tracking-wider text-coral-pop">
                {statusLabel}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <h2 className="font-display text-lg font-bold leading-snug text-cloud">
            {event.name}
          </h2>

          <div className="mt-2 flex items-center gap-1.5 text-sm text-cloud/70">
            <MapPin className="h-4 w-4 shrink-0 text-cloud/45" aria-hidden="true" />
            <span className="truncate">{event.venue}</span>
          </div>

          <p className="mt-1 text-xs text-cloud/50">
            {dateParts.fullDateLabel} · {dateParts.timeLabel}
          </p>
        </div>

        <div className="mt-5 flex items-end justify-between gap-3 border-t border-graphite/80 pt-4">
          <div>
            <p className="font-display text-xl font-bold text-lime-electric">
              {formatPrice(event.ticket_price)}
            </p>
            <p
              className={[
                "mt-0.5 font-display text-xs font-medium",
                lowSeats ? "text-coral-pop" : "text-cloud/60",
              ].join(" ")}
            >
              {past
                ? "Past Event"
                : soldOut
                  ? "No seats left"
                  : lowSeats
                    ? `Only ${event.seats_available} left`
                    : `${event.seats_available} left`}
            </p>
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onBook?.(event)}
            className={[
              "rounded-xl px-5 py-2.5 font-display text-sm font-semibold transition-all",
              disabled
                ? "cursor-not-allowed border border-graphite bg-midnight text-cloud/40"
                : "bg-lime-electric text-midnight hover:bg-lime-electric/90 active:scale-[0.98]",
            ].join(" ")}
          >
            {past ? "Ended" : soldOut ? "Sold Out" : "Book"}
          </button>
        </div>
      </div>
    </article>
  );
}

export default EventCard;
