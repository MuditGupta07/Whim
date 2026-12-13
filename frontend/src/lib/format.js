const DECIMAL_MONEY_REGEX = /^\d+(?:\.\d{1,2})?$/;

const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MONTHS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
];

/**
 * Convert a non-negative decimal rupee string (e.g. "499.50") to exact integer paise
 * without floating-point arithmetic.
 */
export function decimalStringToPaise(value) {
  if (typeof value !== "string") {
    throw new TypeError("Price must be a non-negative decimal string");
  }

  const trimmed = value.trim();
  if (!DECIMAL_MONEY_REGEX.test(trimmed)) {
    throw new Error(`Invalid decimal price: "${value}"`);
  }

  const [wholePart, fracPart = ""] = trimmed.split(".");
  const paddedFrac = fracPart.padEnd(2, "0");
  const paise = Number(wholePart) * 100 + Number(paddedFrac);

  if (!Number.isSafeInteger(paise)) {
    throw new RangeError("Price exceeds safe integer paise range");
  }

  return paise;
}

/**
 * Compute exact integer-paise subtotal for unitPriceStr * tickets.
 */
export function calculateSubtotalPaise(unitPriceStr, tickets) {
  if (!Number.isInteger(tickets) || tickets < 0) {
    throw new RangeError("Ticket count must be a non-negative integer");
  }

  const subtotal = decimalStringToPaise(unitPriceStr) * tickets;
  if (!Number.isSafeInteger(subtotal)) {
    throw new RangeError("Subtotal exceeds safe integer paise range");
  }

  return subtotal;
}

/**
 * Format integer paise into "Free" or "₹X,XXX" / "₹X,XXX.XX".
 */
export function formatPaise(paise) {
  if (!Number.isInteger(paise) || paise < 0) {
    throw new RangeError("Paise must be a non-negative integer");
  }

  if (paise === 0) {
    return "Free";
  }

  const rupees = Math.floor(paise / 100);
  const remainder = paise % 100;
  const formattedRupees = rupees.toLocaleString("en-IN");

  if (remainder === 0) {
    return `₹${formattedRupees}`;
  }

  return `₹${formattedRupees}.${String(remainder).padStart(2, "0")}`;
}

/**
 * Format a decimal rupee string into "Free" or Indian rupee display format.
 */
export function formatPrice(decimalStr) {
  return formatPaise(decimalStringToPaise(decimalStr));
}

function parseValidDate(input, label) {
  if (typeof input !== "string" || !input.trim()) {
    throw new Error(`${label} must be a non-empty date string`);
  }

  const date = new Date(input);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid ${label}: "${input}"`);
  }

  return date;
}

/**
 * Convert a local datetime-local input ("YYYY-MM-DDTHH:MM") to a UTC ISO string ending in "Z".
 */
export function toUtcIso(localDateTimeStr) {
  return parseValidDate(localDateTimeStr, "local datetime").toISOString();
}

/**
 * Convert a UTC ISO timestamp to a local "YYYY-MM-DDTHH:MM" string for datetime-local inputs.
 */
export function toLocalDateTimeInput(utcIsoStr) {
  const date = parseValidDate(utcIsoStr, "UTC ISO timestamp");
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

/**
 * Extract stacked date pill parts and readable labels from a UTC ISO timestamp.
 */
export function formatEventDateParts(utcIso) {
  const date = parseValidDate(utcIso, "event timestamp");

  return {
    weekday: WEEKDAYS[date.getDay()],
    day: String(date.getDate()).padStart(2, "0"),
    month: MONTHS[date.getMonth()],
    timeLabel: date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }),
    fullDateLabel: date.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
  };
}

/**
 * Return true when event start time has arrived or passed (utcIso <= nowMs).
 */
export function isEventPast(utcIso, nowMs = Date.now()) {
  const timestamp = Date.parse(utcIso);
  if (Number.isNaN(timestamp)) {
    throw new Error(`Invalid event timestamp: "${utcIso}"`);
  }

  return timestamp <= nowMs;
}
