import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TOKEN_STORAGE_KEY } from "../../lib/api";
import AddSeatsModal from "../AddSeatsModal";

const SAMPLE_EVENT = {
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

describe("AddSeatsModal", () => {
  let fetchMock;

  beforeEach(() => {
    localStorage.setItem(TOKEN_STORAGE_KEY, "admin-jwt");
    fetchMock = vi.fn();
    globalThis.fetch = fetchMock;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("displays target event name and current seats_available", () => {
    render(
      <AddSeatsModal
        event={SAMPLE_EVENT}
        onClose={vi.fn()}
        onUpdated={vi.fn()}
      />
    );

    expect(screen.getByText("Midnight Jazz Session")).toBeInTheDocument();
    expect(screen.getByText(/12/)).toBeInTheDocument();
  });

  it("rejects non-positive seat counts inline without calling fetch", async () => {
    const user = userEvent.setup();

    render(
      <AddSeatsModal
        event={SAMPLE_EVENT}
        onClose={vi.fn()}
        onUpdated={vi.fn()}
      />
    );

    const input = screen.getByLabelText(/seats to add|additional seats/i);
    await user.clear(input);
    await user.type(input, "0");
    await user.click(screen.getByRole("button", { name: /add seats/i }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("submits POST /api/events/:id/add-seats with { seats } and invokes onUpdated", async () => {
    const user = userEvent.setup();
    const onUpdated = vi.fn();
    const updatedEvent = { ...SAMPLE_EVENT, seats_available: 37 };

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => updatedEvent,
    });

    render(
      <AddSeatsModal
        event={SAMPLE_EVENT}
        onClose={vi.fn()}
        onUpdated={onUpdated}
      />
    );

    const input = screen.getByLabelText(/seats to add|additional seats/i);
    await user.clear(input);
    await user.type(input, "25");
    await user.click(screen.getByRole("button", { name: /add seats/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/events\/1\/add-seats$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ seats: 25 });
    expect(onUpdated).toHaveBeenCalledWith(updatedEvent);
  });

  it("displays 400, 422, and 404 server errors inline in role=alert", async () => {
    const user = userEvent.setup();

    fetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({ detail: "Invalid seat adjustment" }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 422,
        json: async () => ({
          detail: [{ msg: "Input should be less than or equal to 1000000" }],
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({ detail: "Event not found" }),
      });

    render(
      <AddSeatsModal
        event={SAMPLE_EVENT}
        onClose={vi.fn()}
        onUpdated={vi.fn()}
      />
    );

    const input = screen.getByLabelText(/seats to add|additional seats/i);
    await user.clear(input);
    await user.type(input, "10");
    const submitBtn = screen.getByRole("button", { name: /add seats/i });

    await user.click(submitBtn);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid seat adjustment"
    );

    await user.click(submitBtn);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Input should be less than or equal to 1000000"
    );

    await user.click(submitBtn);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Event not found"
    );
  });
});
