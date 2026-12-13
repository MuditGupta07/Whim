import { describe, expect, it } from "vitest";
import {
  calculateSubtotalPaise,
  decimalStringToPaise,
  formatEventDateParts,
  formatPaise,
  formatPrice,
  isEventPast,
  toLocalDateTimeInput,
  toUtcIso,
} from "../format";

describe("decimalStringToPaise", () => {
  it("converts valid decimal strings to exact integer paise without float drift", () => {
    expect(decimalStringToPaise("0.00")).toBe(0);
    expect(decimalStringToPaise("499.50")).toBe(49950);
    expect(decimalStringToPaise("1000")).toBe(100000);
    expect(decimalStringToPaise("2.30")).toBe(230);
    expect(decimalStringToPaise("0.05")).toBe(5);
  });

  it("rejects invalid or negative decimal strings", () => {
    expect(() => decimalStringToPaise("-10.00")).toThrow();
    expect(() => decimalStringToPaise("abc")).toThrow();
    expect(() => decimalStringToPaise("")).toThrow();
    expect(() => decimalStringToPaise("12.345")).toThrow();
    expect(() => decimalStringToPaise(null)).toThrow();
  });
});

describe("calculateSubtotalPaise", () => {
  it("computes exact integer-paise subtotals", () => {
    expect(calculateSubtotalPaise("499.50", 3)).toBe(149850);
    expect(calculateSubtotalPaise("2.30", 3)).toBe(690);
    expect(calculateSubtotalPaise("0.00", 5)).toBe(0);
  });
});

describe("formatPaise and formatPrice", () => {
  it("formats zero as Free", () => {
    expect(formatPaise(0)).toBe("Free");
    expect(formatPrice("0.00")).toBe("Free");
  });

  it("formats fractional paise with two decimals and ₹ symbol", () => {
    expect(formatPaise(49950)).toBe("₹499.50");
    expect(formatPrice("499.50")).toBe("₹499.50");
    expect(formatPaise(5)).toBe("₹0.05");
  });

  it("formats whole rupee amounts consistently with grouping", () => {
    expect(formatPaise(149900)).toBe("₹1,499");
    expect(formatPrice("1499.00")).toBe("₹1,499");
  });
});

describe("toUtcIso and toLocalDateTimeInput", () => {
  it("converts local datetime-local strings to UTC ISO ending in Z", () => {
    const localInput = "2026-12-20T18:30";
    const expectedUtc = new Date(localInput).toISOString();

    const result = toUtcIso(localInput);
    expect(result.endsWith("Z")).toBe(true);
    expect(result).toBe(expectedUtc);
  });

  it("round-trips UTC ISO back to YYYY-MM-DDTHH:MM local input", () => {
    const original = "2026-12-20T18:30";
    const utcIso = toUtcIso(original);
    const roundTripped = toLocalDateTimeInput(utcIso);

    expect(roundTripped).toBe(original);
    expect(roundTripped).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });
});

describe("formatEventDateParts", () => {
  it("returns stacked card date pill parts and labels", () => {
    // Construct from local date components so weekday/day/month are TZ-independent
    const localDate = new Date(2026, 3, 25, 19, 30); // Sat, Apr 25 2026 19:30 local
    const parts = formatEventDateParts(localDate.toISOString());

    expect(parts.weekday).toBe("SAT");
    expect(parts.day).toBe("25");
    expect(parts.month).toBe("APR");
    expect(typeof parts.timeLabel).toBe("string");
    expect(parts.timeLabel.length).toBeGreaterThan(0);
    expect(typeof parts.fullDateLabel).toBe("string");
    expect(parts.fullDateLabel).toContain("2026");
  });
});

describe("isEventPast", () => {
  it("treats event start time <= nowMs as past and > nowMs as upcoming", () => {
    const nowMs = Date.parse("2026-12-20T18:30:00Z");

    expect(isEventPast("2026-12-20T18:29:59Z", nowMs)).toBe(true);
    expect(isEventPast("2026-12-20T18:30:00Z", nowMs)).toBe(true);
    expect(isEventPast("2026-12-20T18:30:01Z", nowMs)).toBe(false);
  });
});
