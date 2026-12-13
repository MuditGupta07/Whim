const CATEGORIES = [
  "All",
  "Music",
  "Comedy",
  "Arts & Culture",
  "Food & Drink",
  "Sports",
  "Workshops",
];

export function CategoryPills({ selectedCategory, onSelectCategory }) {
  return (
    <div
      role="group"
      aria-label="Event categories"
      className="flex flex-wrap items-center gap-2"
    >
      {CATEGORIES.map((category) => {
        const isActive = selectedCategory === category;
        return (
          <button
            key={category}
            type="button"
            aria-pressed={isActive}
            onClick={() => onSelectCategory(category)}
            className={[
              "rounded-full border px-4 py-1.5 font-display text-xs font-semibold tracking-wide transition-all",
              isActive
                ? "border-lime-electric bg-lime-electric text-midnight shadow-sm"
                : "border-graphite bg-surface text-cloud/75 hover:border-cloud/30 hover:text-cloud",
            ].join(" ")}
          >
            {category}
          </button>
        );
      })}
    </div>
  );
}

export default CategoryPills;
