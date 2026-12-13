import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EventCard from "../EventCard";

const BASE_EVENT = {
  id: 1,
  event_code: "JAZZ-01",
  name: "Midnight Jazz Session",
  venue: "Blue Note Rooftop",
  category: "Music",
  event_time: "2099-06-15T18:00:00Z",
  ticket_price: "499.50",
  seats_available: 12,
  created_at: "2026-01-01T00:00:00Z",
};

const FIXED_NOW_MS = Date.parse("2026-12-13T12:00:00Z");

describe("EventCard", () => {
  it("renders upcoming event details, price, seats left, and calls onBook when Book is clicked", async () => {
    const user = userEvent.setup();
    const onBook = vi.fn();

    render(
      <EventCard event={BASE_EVENT} onBook={onBook} nowMs={FIXED_NOW_MS} />
    );

    expect(screen.getByText("Midnight Jazz Session")).toBeInTheDocument();
    expect(screen.getByText(/Blue Note Rooftop/i)).toBeInTheDocument();
    expect(screen.getByText("Music")).toBeInTheDocument();
    expect(screen.getByText("₹499.50")).toBeInTheDocument();
    expect(screen.getByText(/12\s*(seats\s*)?left/i)).toBeInTheDocument();

    const bookBtn = screen.getByRole("button", { name: /book/i });
    expect(bookBtn).toBeEnabled();

    await user.click(bookBtn);
    expect(onBook).toHaveBeenCalledTimes(1);
    expect(onBook).toHaveBeenCalledWith(BASE_EVENT);
  });

  it("displays Free when ticket_price is 0.00", () => {
    render(
      <EventCard
        event={{ ...BASE_EVENT, ticket_price: "0.00" }}
        onBook={vi.fn()}
        nowMs={FIXED_NOW_MS}
      />
    );

    expect(screen.getByText("Free")).toBeInTheDocument();
  });

  it("disables booking and shows Sold Out when seats_available is 0", async () => {
    const user = userEvent.setup();
    const onBook = vi.fn();

    render(
      <EventCard
        event={{ ...BASE_EVENT, seats_available: 0 }}
        onBook={onBook}
        nowMs={FIXED_NOW_MS}
      />
    );

    expect(screen.getAllByText(/sold out/i).length).toBeGreaterThan(0);

    const actionBtn = screen.getByRole("button", { name: /sold out|book/i });
    expect(actionBtn).toBeDisabled();

    await user.click(actionBtn);
    expect(onBook).not.toHaveBeenCalled();
  });

  it("disables booking and shows Ended / Past Event for past events even with seats remaining", async () => {
    const user = userEvent.setup();
    const onBook = vi.fn();

    render(
      <EventCard
        event={{
          ...BASE_EVENT,
          event_time: "2020-01-01T10:00:00Z",
          seats_available: 25,
        }}
        onBook={onBook}
        nowMs={FIXED_NOW_MS}
      />
    );

    expect(screen.getAllByText(/past event|ended/i).length).toBeGreaterThan(0);

    const actionBtn = screen.getByRole("button", {
      name: /ended|past event|book/i,
    });
    expect(actionBtn).toBeDisabled();

    await user.click(actionBtn);
    expect(onBook).not.toHaveBeenCalled();
  });
});
