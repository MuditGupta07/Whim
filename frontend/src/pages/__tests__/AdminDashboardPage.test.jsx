import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../../context/AuthContext";
import { TOKEN_STORAGE_KEY } from "../../lib/api";
import AdminDashboardPage from "../AdminDashboardPage";

const ADMIN_EVENTS = [
  {
    id: 1,
    event_code: "JAZZ-01",
    name: "Midnight Jazz Session",
    venue: "Blue Note Rooftop",
    category: "Music",
    event_time: "2099-06-15T18:00:00Z",
    ticket_price: "499.50",
    seats_available: 12,
    created_at: "2026-01-01T00:00:00Z",
  },
  {
    id: 2,
    event_code: "FULL-02",
    name: "Sold Out Warehouse Rave",
    venue: "Docklands",
    category: "Music",
    event_time: "2099-07-10T22:00:00Z",
    ticket_price: "999.00",
    seats_available: 0,
    created_at: "2026-01-01T00:00:00Z",
  },
  {
    id: 3,
    event_code: "PAST-03",
    name: "Retro Synth Night",
    venue: "Warehouse 9",
    category: "Music",
    event_time: "2020-01-01T10:00:00Z",
    ticket_price: "250.00",
    seats_available: 40,
    created_at: "2019-12-01T00:00:00Z",
  },
];

function setupFetch({
  eventsResponse = { ok: true, status: 200, data: ADMIN_EVENTS },
  deleteHandler = () => ({ ok: true, status: 204, data: null }),
} = {}) {
  localStorage.setItem(TOKEN_STORAGE_KEY, "admin-jwt");

  const fetchMock = vi.fn(async (url, init) => {
    if (url.endsWith("/api/auth/me")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 1,
          name: "Admin",
          email: "admin@whim.local",
          role: "admin",
        }),
      };
    }

    if (url.includes("/api/events?include_past=true")) {
      return {
        ok: eventsResponse.ok,
        status: eventsResponse.status,
        json: async () => eventsResponse.data,
      };
    }

    if (init?.method === "DELETE" && /\/api\/events\/\d+$/.test(url)) {
      const res = deleteHandler(url);
      return {
        ok: res.ok,
        status: res.status,
        json: async () => res.data,
      };
    }

    return {
      ok: false,
      status: 404,
      json: async () => ({ detail: "Not found" }),
    };
  });

  globalThis.fetch = fetchMock;
  return fetchMock;
}

function renderAdminDashboard() {
  return render(
    <MemoryRouter initialEntries={["/admin"]}>
      <AuthProvider>
        <AdminDashboardPage />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe("AdminDashboardPage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("loads GET /api/events?include_past=true and renders upcoming, sold out, and past events", async () => {
    const fetchMock = setupFetch();
    renderAdminDashboard();

    expect(
      await screen.findByText("Midnight Jazz Session")
    ).toBeInTheDocument();
    expect(screen.getByText("Sold Out Warehouse Rave")).toBeInTheDocument();
    expect(screen.getByText("Retro Synth Night")).toBeInTheDocument();

    expect(screen.getByText("JAZZ-01")).toBeInTheDocument();
    expect(screen.getByText("₹499.50")).toBeInTheDocument();
    expect(screen.getByText(/^Upcoming$/i)).toBeInTheDocument();
    expect(screen.getByText(/^Sold Out$/i)).toBeInTheDocument();
    expect(screen.getByText(/^Past$|^Ended$/i)).toBeInTheDocument();

    expect(
      fetchMock.mock.calls.some(([url]) =>
        url.includes("/api/events?include_past=true")
      )
    ).toBe(true);
  });

  it("opens Create, Edit, and Add Seats modals from dashboard actions", async () => {
    const user = userEvent.setup();
    setupFetch();
    renderAdminDashboard();

    expect(
      await screen.findByText("Midnight Jazz Session")
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /create event/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText(/seats available/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /close|cancel/i }));

    const editButtons = screen.getAllByRole("button", { name: /^edit/i });
    await user.click(editButtons[0]);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText(/event code/i)).toHaveValue("JAZZ-01");
    await user.click(screen.getByRole("button", { name: /close|cancel/i }));

    const addSeatsButtons = screen.getAllByRole("button", {
      name: /add seats/i,
    });
    await user.click(addSeatsButtons[0]);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(
      screen.getByLabelText(/seats to add|additional seats/i)
    ).toBeInTheDocument();
  });

  it("deletes an event via inline confirmation (no window.confirm) on 204 No Content", async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, "confirm");
    const fetchMock = setupFetch({
      eventsResponse: { ok: true, status: 200, data: [ADMIN_EVENTS[0]] },
    });

    renderAdminDashboard();
    expect(
      await screen.findByText("Midnight Jazz Session")
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^delete/i }));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(
      fetchMock.mock.calls.some(([, init]) => init?.method === "DELETE")
    ).toBe(false);

    await user.click(
      screen.getByRole("button", { name: /confirm delete|yes, delete/i })
    );

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            url.endsWith("/api/events/1") && init?.method === "DELETE"
        )
      ).toBe(true);
    });

    await waitFor(() => {
      expect(
        screen.queryByText("Midnight Jazz Session")
      ).not.toBeInTheDocument();
    });
  });

  it("displays 409 error inline and keeps the event when delete is blocked by existing bookings", async () => {
    const user = userEvent.setup();
    setupFetch({
      eventsResponse: { ok: true, status: 200, data: [ADMIN_EVENTS[0]] },
      deleteHandler: () => ({
        ok: false,
        status: 409,
        data: { detail: "Cannot delete event with existing bookings" },
      }),
    });

    renderAdminDashboard();
    expect(
      await screen.findByText("Midnight Jazz Session")
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^delete/i }));
    await user.click(
      screen.getByRole("button", { name: /confirm delete|yes, delete/i })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Cannot delete event with existing bookings"
    );
    expect(screen.getByText("Midnight Jazz Session")).toBeInTheDocument();
  });

  it("displays an inline error banner when initial load fails (500/403)", async () => {
    setupFetch({
      eventsResponse: {
        ok: false,
        status: 403,
        data: { detail: "Admin privileges required" },
      },
    });

    renderAdminDashboard();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Admin privileges required"
    );
  });
});
