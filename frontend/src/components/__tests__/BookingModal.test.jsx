import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TOKEN_STORAGE_KEY } from "../../lib/api";
import BookingModal from "../BookingModal";

const SAMPLE_EVENT = {
  id: 1,
  event_code: "JAZZ-01",
  name: "Midnight Jazz Session",
  venue: "Blue Note Rooftop",
  category: "Music",
  event_time: "2099-06-15T18:00:00Z",
  ticket_price: "499.50",
  seats_available: 3,
  created_at: "2026-01-01T00:00:00Z",
};

describe("BookingModal", () => {
  let fetchMock;

  beforeEach(() => {
    localStorage.setItem(TOKEN_STORAGE_KEY, "valid-user-jwt");
    fetchMock = vi.fn();
    globalThis.fetch = fetchMock;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("renders event details and enforces stepper bounds from 1 to seats_available", async () => {
    const user = userEvent.setup();

    render(
      <BookingModal
        event={SAMPLE_EVENT}
        onClose={vi.fn()}
        onBooked={vi.fn()}
      />
    );

    expect(screen.getByText("Midnight Jazz Session")).toBeInTheDocument();
    expect(screen.getByText(/Blue Note Rooftop/i)).toBeInTheDocument();
    expect(screen.getByText(/3\s*(seats\s*)?(available|left)/i)).toBeInTheDocument();

    const decrementBtn = screen.getByRole("button", {
      name: /decrease|minus/i,
    });
    const incrementBtn = screen.getByRole("button", {
      name: /increase|plus/i,
    });

    expect(decrementBtn).toBeDisabled();
    expect(incrementBtn).toBeEnabled();

    await user.click(incrementBtn);
    await user.click(incrementBtn);

    expect(decrementBtn).toBeEnabled();
    expect(incrementBtn).toBeDisabled();
  });

  it("calculates exact integer-paise subtotal without float drift and displays Free for 0.00", async () => {
    const user = userEvent.setup();

    const { rerender } = render(
      <BookingModal
        event={{ ...SAMPLE_EVENT, ticket_price: "2.30", seats_available: 5 }}
        onClose={vi.fn()}
        onBooked={vi.fn()}
      />
    );

    const incrementBtn = screen.getByRole("button", {
      name: /increase|plus/i,
    });
    await user.click(incrementBtn);
    await user.click(incrementBtn);

    expect(screen.getByText("₹6.90")).toBeInTheDocument();

    rerender(
      <BookingModal
        event={{ ...SAMPLE_EVENT, ticket_price: "0.00", seats_available: 5 }}
        onClose={vi.fn()}
        onBooked={vi.fn()}
      />
    );

    expect(screen.getAllByText("Free").length).toBeGreaterThan(0);
  });

  it("submits POST /api/events/:id/book with { tickets }, shows ticket confirmation, and calls onBooked", async () => {
    const user = userEvent.setup();
    const onBooked = vi.fn();
    const bookingResponse = {
      id: 101,
      user_id: 2,
      event_id: 1,
      tickets: 2,
      unit_price: "499.50",
      total_price: "999.00",
      booked_at: "2026-12-13T10:00:00Z",
      status: "confirmed",
      event: {
        id: 1,
        event_code: "JAZZ-01",
        name: "Midnight Jazz Session",
        venue: "Blue Note Rooftop",
        category: "Music",
        event_time: "2099-06-15T18:00:00Z",
      },
    };

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => bookingResponse,
    });

    render(
      <BookingModal
        event={SAMPLE_EVENT}
        onClose={vi.fn()}
        onBooked={onBooked}
      />
    );

    await user.click(screen.getByRole("button", { name: /increase|plus/i }));
    await user.click(
      screen.getByRole("button", { name: /confirm booking|book tickets/i })
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/events\/1\/book$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ tickets: 2 });

    expect(await screen.findByText(/confirmed/i)).toBeInTheDocument();
    expect(screen.getByText(/₹999/)).toBeInTheDocument();
    expect(onBooked).toHaveBeenCalledWith(bookingResponse);
  });

  it("handles 409 Conflict inline and invokes onConflict to refresh stale seats", async () => {
    const user = userEvent.setup();
    const onConflict = vi.fn();

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({ detail: "Not enough seats available" }),
    });

    render(
      <BookingModal
        event={SAMPLE_EVENT}
        onClose={vi.fn()}
        onBooked={vi.fn()}
        onConflict={onConflict}
      />
    );

    await user.click(
      screen.getByRole("button", { name: /confirm booking|book tickets/i })
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Not enough seats available");
    expect(onConflict).toHaveBeenCalledTimes(1);
  });

  it("displays 400 and 422 server errors inline in role=alert", async () => {
    const user = userEvent.setup();

    fetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({ detail: "Event has already started" }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 422,
        json: async () => ({
          detail: "Total booking price exceeds maximum limit",
        }),
      });

    render(
      <BookingModal
        event={SAMPLE_EVENT}
        onClose={vi.fn()}
        onBooked={vi.fn()}
      />
    );

    const confirmBtn = screen.getByRole("button", {
      name: /confirm booking|book tickets/i,
    });
    await user.click(confirmBtn);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Event has already started"
    );

    await user.click(confirmBtn);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Total booking price exceeds maximum limit"
    );
  });

  it("prevents double-submit while pending and closes on Close click or Escape key", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    let resolveFetch;

    fetchMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );

    render(
      <BookingModal
        event={SAMPLE_EVENT}
        onClose={onClose}
        onBooked={vi.fn()}
      />
    );

    const confirmBtn = screen.getByRole("button", {
      name: /confirm booking|book tickets/i,
    });
    await user.click(confirmBtn);

    expect(confirmBtn).toBeDisabled();
    await user.click(confirmBtn);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveFetch({
      ok: true,
      status: 201,
      json: async () => ({
        id: 102,
        user_id: 2,
        event_id: 1,
        tickets: 1,
        unit_price: "499.50",
        total_price: "499.50",
        booked_at: "2026-12-13T10:00:00Z",
        status: "confirmed",
        event: {
          id: 1,
          event_code: "JAZZ-01",
          name: "Midnight Jazz Session",
          venue: "Blue Note Rooftop",
          category: "Music",
          event_time: "2099-06-15T18:00:00Z",
        },
      }),
    });

    await screen.findByText(/confirmed/i);

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: /close|done/i }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
