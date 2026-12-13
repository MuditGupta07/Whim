import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../../context/AuthContext";
import { TOKEN_STORAGE_KEY } from "../../lib/api";
import MyBookingsPage from "../MyBookingsPage";

const UPCOMING_CONFIRMED_BOOKING = {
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

const PAST_CONFIRMED_BOOKING = {
  id: 102,
  user_id: 2,
  event_id: 2,
  tickets: 1,
  unit_price: "250.00",
  total_price: "250.00",
  booked_at: "2019-12-20T10:00:00Z",
  status: "confirmed",
  event: {
    id: 2,
    event_code: "OLD-02",
    name: "Retro Synth Night",
    venue: "Warehouse 9",
    category: "Music",
    event_time: "2020-01-01T10:00:00Z",
  },
};

const CANCELLED_BOOKING = {
  id: 103,
  user_id: 2,
  event_id: 3,
  tickets: 3,
  unit_price: "100.00",
  total_price: "300.00",
  booked_at: "2026-12-12T10:00:00Z",
  status: "cancelled",
  event: {
    id: 3,
    event_code: "COM-03",
    name: "Late Laughs Club",
    venue: "Habitat Studio",
    category: "Comedy",
    event_time: "2099-07-01T19:00:00Z",
  },
};

function setupFetch({
  bookingsResponse = {
    ok: true,
    status: 200,
    data: [UPCOMING_CONFIRMED_BOOKING, CANCELLED_BOOKING],
  },
  cancelHandler = () => ({
    ok: true,
    status: 200,
    data: { ...UPCOMING_CONFIRMED_BOOKING, status: "cancelled" },
  }),
} = {}) {
  localStorage.setItem(TOKEN_STORAGE_KEY, "valid-user-jwt");

  const fetchMock = vi.fn(async (url) => {
    if (url.endsWith("/api/auth/me")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 2,
          name: "Alex",
          email: "alex@example.com",
          role: "user",
        }),
      };
    }

    if (url.endsWith("/api/bookings/me")) {
      return {
        ok: bookingsResponse.ok,
        status: bookingsResponse.status,
        json: async () => bookingsResponse.data,
      };
    }

    if (/\/api\/bookings\/\d+\/cancel$/.test(url)) {
      const res = cancelHandler(url);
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

function renderMyBookingsPage() {
  return render(
    <MemoryRouter initialEntries={["/bookings"]}>
      <AuthProvider>
        <MyBookingsPage />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe("MyBookingsPage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("loads GET /api/bookings/me and displays immutable snapshot prices and statuses", async () => {
    setupFetch();
    renderMyBookingsPage();

    expect(
      await screen.findByText("Midnight Jazz Session")
    ).toBeInTheDocument();
    expect(screen.getByText(/Blue Note Rooftop/i)).toBeInTheDocument();
    expect(screen.getByText(/₹999/)).toBeInTheDocument();
    expect(screen.getByText(/Confirmed/i)).toBeInTheDocument();

    expect(screen.getByText("Late Laughs Club")).toBeInTheDocument();
    expect(screen.getByText(/₹300/)).toBeInTheDocument();
    expect(screen.getByText(/Cancelled/i)).toBeInTheDocument();
  });

  it("renders a clean empty state with a link to Discover Events when bookings list is empty", async () => {
    setupFetch({
      bookingsResponse: { ok: true, status: 200, data: [] },
    });

    renderMyBookingsPage();

    const discoverLink = await screen.findByRole("link", {
      name: /discover events/i,
    });
    expect(discoverLink).toHaveAttribute("href", "/events");
  });

  it("uses inline confirmation (no window.confirm) to cancel via POST /api/bookings/:id/cancel", async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, "confirm");
    const fetchMock = setupFetch({
      bookingsResponse: {
        ok: true,
        status: 200,
        data: [UPCOMING_CONFIRMED_BOOKING],
      },
    });

    renderMyBookingsPage();
    expect(
      await screen.findByText("Midnight Jazz Session")
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^cancel/i }));

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(
      fetchMock.mock.calls.some(([url]) => url.includes("/cancel"))
    ).toBe(false);

    await user.click(
      screen.getByRole("button", { name: /confirm cancel|yes, cancel/i })
    );

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            url.endsWith("/api/bookings/101/cancel") && init?.method === "POST"
        )
      ).toBe(true);
    });

    expect(await screen.findByText(/Cancelled/i)).toBeInTheDocument();
  });

  it("does not offer an active Cancel action for cancelled or past bookings", async () => {
    setupFetch({
      bookingsResponse: {
        ok: true,
        status: 200,
        data: [PAST_CONFIRMED_BOOKING, CANCELLED_BOOKING],
      },
    });

    renderMyBookingsPage();
    expect(await screen.findByText("Retro Synth Night")).toBeInTheDocument();
    expect(screen.getByText("Late Laughs Club")).toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: /cancel/i })
    ).not.toBeInTheDocument();
  });

  it("displays inline role=alert error banners on cancel failure (409/400) and load failure (500)", async () => {
    const user = userEvent.setup();

    setupFetch({
      bookingsResponse: {
        ok: true,
        status: 200,
        data: [UPCOMING_CONFIRMED_BOOKING],
      },
      cancelHandler: () => ({
        ok: false,
        status: 409,
        data: { detail: "Booking is already cancelled" },
      }),
    });

    const { unmount } = renderMyBookingsPage();
    expect(
      await screen.findByText("Midnight Jazz Session")
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^cancel/i }));
    await user.click(
      screen.getByRole("button", { name: /confirm cancel|yes, cancel/i })
    );

    const cancelAlert = await screen.findByRole("alert");
    expect(cancelAlert).toHaveTextContent("Booking is already cancelled");
    unmount();

    setupFetch({
      bookingsResponse: {
        ok: false,
        status: 500,
        data: { detail: "Failed to load bookings" },
      },
    });
    renderMyBookingsPage();

    const loadAlert = await screen.findByRole("alert");
    expect(loadAlert).toHaveTextContent("Failed to load bookings");
  });
});
