import { useState } from "react";
import { RotateCcw, Search, SlidersHorizontal } from "lucide-react";

export function SearchFilterBar({
  filters,
  onChange,
  onReset,
  validationError,
  hasActiveFilters,
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);

  function handleFieldChange(field) {
    return (event) => {
      onChange({
        ...filters,
        [field]: event.target.value,
      });
    };
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <label htmlFor="events-search" className="sr-only">
            Search events
          </label>
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-cloud/45"
            aria-hidden="true"
          />
          <input
            id="events-search"
            type="search"
            value={filters.name}
            onChange={handleFieldChange("name")}
            placeholder="Search concerts, comedy clubs, workshops..."
            className="w-full rounded-xl border border-graphite bg-surface py-3 pl-11 pr-4 text-sm text-cloud placeholder:text-cloud/40 focus:border-lime-electric focus:outline-none focus:ring-1 focus:ring-lime-electric transition-colors"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((prev) => !prev)}
            className={[
              "inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition-colors",
              filtersOpen
                ? "border-lime-electric/70 bg-lime-electric/10 text-lime-electric"
                : "border-graphite bg-surface text-cloud/85 hover:border-cloud/30 hover:text-cloud",
            ].join(" ")}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Filters</span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 rounded-xl border border-graphite bg-surface px-3.5 py-3 text-sm font-medium text-cloud/75 hover:border-coral-pop/50 hover:text-coral-pop transition-colors"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {filtersOpen && (
        <div className="rounded-2xl border border-graphite bg-surface p-4 sm:p-5 animate-fade-slide-up">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label
                htmlFor="filter-venue"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-cloud/65"
              >
                Venue
              </label>
              <input
                id="filter-venue"
                type="text"
                value={filters.venue}
                onChange={handleFieldChange("venue")}
                placeholder="e.g. Blue Note"
                className="w-full rounded-xl border border-graphite bg-midnight px-3.5 py-2.5 text-sm text-cloud placeholder:text-cloud/35 focus:border-lime-electric focus:outline-none focus:ring-1 focus:ring-lime-electric"
              />
            </div>

            <div>
              <label
                htmlFor="filter-min-price"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-cloud/65"
              >
                Min price (₹)
              </label>
              <input
                id="filter-min-price"
                type="number"
                min="0"
                step="0.01"
                value={filters.minPrice}
                onChange={handleFieldChange("minPrice")}
                placeholder="0"
                className="w-full rounded-xl border border-graphite bg-midnight px-3.5 py-2.5 text-sm text-cloud placeholder:text-cloud/35 focus:border-lime-electric focus:outline-none focus:ring-1 focus:ring-lime-electric"
              />
            </div>

            <div>
              <label
                htmlFor="filter-max-price"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-cloud/65"
              >
                Max price (₹)
              </label>
              <input
                id="filter-max-price"
                type="number"
                min="0"
                step="0.01"
                value={filters.maxPrice}
                onChange={handleFieldChange("maxPrice")}
                placeholder="5000"
                className="w-full rounded-xl border border-graphite bg-midnight px-3.5 py-2.5 text-sm text-cloud placeholder:text-cloud/35 focus:border-lime-electric focus:outline-none focus:ring-1 focus:ring-lime-electric"
              />
            </div>

            <div>
              <label
                htmlFor="filter-start-date"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-cloud/65"
              >
                Start date
              </label>
              <input
                id="filter-start-date"
                type="datetime-local"
                value={filters.startDate}
                onChange={handleFieldChange("startDate")}
                className="w-full rounded-xl border border-graphite bg-midnight px-3.5 py-2.5 text-sm text-cloud focus:border-lime-electric focus:outline-none focus:ring-1 focus:ring-lime-electric"
              />
            </div>

            <div>
              <label
                htmlFor="filter-end-date"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-cloud/65"
              >
                End date
              </label>
              <input
                id="filter-end-date"
                type="datetime-local"
                value={filters.endDate}
                onChange={handleFieldChange("endDate")}
                className="w-full rounded-xl border border-graphite bg-midnight px-3.5 py-2.5 text-sm text-cloud focus:border-lime-electric focus:outline-none focus:ring-1 focus:ring-lime-electric"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-graphite/70 pt-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-cloud/80">
              <input
                type="checkbox"
                checked={filters.upcomingOnly}
                onChange={(e) =>
                  onChange({
                    ...filters,
                    upcomingOnly: e.target.checked,
                  })
                }
                className="h-4 w-4 rounded border-graphite bg-midnight accent-lime-electric"
              />
              <span>Upcoming events only</span>
            </label>

            <button
              type="button"
              onClick={onReset}
              className="text-xs font-medium text-cloud/60 hover:text-lime-electric transition-colors"
            >
              Clear all filters
            </button>
          </div>
        </div>
      )}

      {validationError && (
        <div
          role="alert"
          className="rounded-xl border border-coral-pop/40 bg-coral-pop/10 px-4 py-2.5 text-sm text-coral-pop"
        >
          {validationError}
        </div>
      )}
    </div>
  );
}

export default SearchFilterBar;
