export function EventSkeleton({ count = 6 }) {
  return (
    <div
      aria-label="Loading events"
      className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="overflow-hidden rounded-2xl border border-graphite bg-surface"
        >
          <div className="h-40 animate-shimmer border-b border-graphite" />
          <div className="space-y-4 p-5">
            <div className="h-5 w-3/4 rounded-lg animate-shimmer" />
            <div className="h-4 w-1/2 rounded-lg animate-shimmer" />
            <div className="flex items-center justify-between border-t border-graphite/80 pt-4">
              <div className="space-y-2">
                <div className="h-6 w-20 rounded-lg animate-shimmer" />
                <div className="h-3 w-16 rounded-lg animate-shimmer" />
              </div>
              <div className="h-10 w-24 rounded-xl animate-shimmer" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default EventSkeleton;
