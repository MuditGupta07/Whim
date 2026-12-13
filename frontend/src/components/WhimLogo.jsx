export function WhimLogo({ variant = "full", className = "" }) {
  const emblem = (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-9 w-9 shrink-0"
      aria-hidden="true"
    >
      <rect
        x="0.75"
        y="0.75"
        width="38.5"
        height="38.5"
        rx="9.25"
        fill="#101014"
        stroke="#25252D"
        strokeWidth="1.5"
      />
      <ellipse
        cx="19.5"
        cy="21.5"
        rx="14.5"
        ry="6.8"
        transform="rotate(-22 19.5 21.5)"
        stroke="#C5FF4A"
        strokeOpacity="0.45"
        strokeWidth="1.6"
      />
      <path
        d="M9 15.5L13.6 27.5L19.5 17.5L25.4 27.5L30 15.5"
        stroke="#C5FF4A"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M31.5 5.7L32.4 8.6L35.3 9.5L32.4 10.4L31.5 13.3L30.6 10.4L27.7 9.5L30.6 8.6L31.5 5.7Z"
        fill="#C5FF4A"
      />
    </svg>
  );

  if (variant === "icon") {
    return (
      <span
        className={`inline-flex items-center justify-center ${className}`.trim()}
        aria-label="WHIM"
      >
        {emblem}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-2.5 select-none ${className}`.trim()}
    >
      {emblem}
      <span className="h-5 w-px bg-graphite" aria-hidden="true" />
      <span className="font-display text-xl font-bold tracking-[0.14em] text-cloud">
        WHIM
      </span>
    </span>
  );
}

export default WhimLogo;
