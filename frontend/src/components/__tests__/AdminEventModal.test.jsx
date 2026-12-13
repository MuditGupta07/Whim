import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TOKEN_STORAGE_KEY } from "../../lib/api";
import { toLocalDateTimeInput, toUtcIso } from "../../lib/format";
import AdminEventModal from "../AdminEventModal";

const EXISTING_EVENT = {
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

describe("AdminEventModal", () => {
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

  it("creates an event via POST /api/events with UTC ISO event_time and seats_available", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const created = { ...EXISTING_EVENT, id: 9, event_code: "ROCK-09" };

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => created,
    });

    render(
      <AdminEventModal event={null} onClose={vi.fn()} onSaved={onSaved} />
    );

    await user.type(screen.getByLabelText(/event code/i), "ROCK-09");
    await user.type(screen.getByLabelText(/event name|^name/i), "Indie Rock Night");
    await user.type(screen.getByLabelText(/venue/i), "Antisocial Lower Parel");
    await user.selectOptions(screen.getByLabelText(/category/i), "Music");
    await user.type(
      screen.getByLabelText(/date.*time|event time/i),
      "2026-12-25T20:00"
    );
    await user.type(screen.getByLabelText(/ticket price/i), "799.00");
    await user.type(screen.getByLabelText(/seats available/i), "50");

    await user.click(
      screen.getByRole("button", { name: /create event|save event/i })
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/events$/);
    expect(init.method).toBe("POST");

    const payload = JSON.parse(init.body);
    expect(payload).toEqual({
      event_code: "ROCK-09",
      name: "Indie Rock Night",
      venue: "Antisocial Lower Parel",
      category: "Music",
      event_time: toUtcIso("2026-12-25T20:00"),
      ticket_price: "799.00",
      seats_available: 50,
    });
    expect(payload.event_time.endsWith("Z")).toBe(true);
    expect(onSaved).toHaveBeenCalledWith(created);
  });

  it("displays 409 duplicate event_code error inline on create without closing", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSaved = vi.fn();

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({
        detail: "Event with code 'JAZZ-01' already exists",
      }),
    });

    render(
      <AdminEventModal event={null} onClose={onClose} onSaved={onSaved} />
    );

    await user.type(screen.getByLabelText(/event code/i), "JAZZ-01");
    await user.type(screen.getByLabelText(/event name|^name/i), "Jazz Night");
    await user.type(screen.getByLabelText(/venue/i), "Blue Note");
    await user.selectOptions(screen.getByLabelText(/category/i), "Music");
    await user.type(
      screen.getByLabelText(/date.*time|event time/i),
      "2026-12-25T20:00"
    );
    await user.type(screen.getByLabelText(/ticket price/i), "499.50");
    await user.type(screen.getByLabelText(/seats available/i), "20");

    await user.click(
      screen.getByRole("button", { name: /create event|save event/i })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Event with code 'JAZZ-01' already exists"
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("pre-fills edit mode in local time and omits seats_available on PUT /api/events/:id", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const updated = { ...EXISTING_EVENT, name: "Midnight Jazz Encore" };

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => updated,
    });

    render(
      <AdminEventModal
        event={EXISTING_EVENT}
        onClose={vi.fn()}
        onSaved={onSaved}
      />
    );

    expect(screen.getByLabelText(/event code/i)).toHaveValue("JAZZ-01");
    expect(screen.getByLabelText(/event name|^name/i)).toHaveValue(
      "Midnight Jazz Session"
    );
    expect(screen.getByLabelText(/date.*time|event time/i)).toHaveValue(
      toLocalDateTimeInput(EXISTING_EVENT.event_time)
    );
    expect(screen.queryByLabelText(/seats available/i)).not.toBeInTheDocument();

    const nameInput = screen.getByLabelText(/event name|^name/i);
    await user.clear(nameInput);
    await user.type(nameInput, "Midnight Jazz Encore");

    await user.click(
      screen.getByRole("button", { name: /save changes|update event/i })
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/events\/1$/);
    expect(init.method).toBe("PUT");

    const sentBody = JSON.parse(init.body);
    expect(sentBody).not.toHaveProperty("seats_available");
    expect(sentBody.name).toBe("Midnight Jazz Encore");
    expect(onSaved).toHaveBeenCalledWith(updated);
  });

  it("displays 409 and 422 server errors inline on edit", async () => {
    const user = userEvent.setup();

    fetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        json: async () => ({ detail: "Event code already in use" }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 422,
        json: async () => ({
          detail: [{ msg: "Amount must not exceed 10000000.00" }],
        }),
      });

    render(
      <AdminEventModal
        event={EXISTING_EVENT}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );

    const saveBtn = screen.getByRole("button", {
      name: /save changes|update event/i,
    });
    await user.click(saveBtn);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Event code already in use"
    );

    await user.click(saveBtn);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Amount must not exceed 10000000.00"
    );
  });
});
