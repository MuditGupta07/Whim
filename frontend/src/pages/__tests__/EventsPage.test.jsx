import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../../context/AuthContext";
import { TOKEN_STORAGE_KEY } from "../../lib/api";
import EventsPage from "../EventsPage";

const UPCOMING_EVENTS = [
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
    event_code: "COM-02",
    name: "Late Laughs Club",
    venue: "Habitat Studio",
    category: "Comedy",
    event_time: "2099-06-20T20:00:00Z",
    ticket_price: "299.00",
    seats_available: 8,
    created_at: "2026-01-01T00:00:00Z",
  },
];

function setupFetchRouter({
  eventsResponse = { ok: true, status: 200, data: UPCOMING_EVENTS },
  searchHandler = () => ({ ok: true, status: 200, data: [UPCOMING_EVENTS[0]] }),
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

    if (url.includes("/api/events/search")) {
      const res = searchHandler(url);
      return {
        ok: res.ok,
        status: res.status,
        json: async () => res.data,
      };
    }

    if (url.endsWith("/api/events")) {
      return {
        ok: eventsResponse.ok,
        status: eventsResponse.status,
        json: async () => eventsResponse.data,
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

function renderEventsPage() {
  return render(
    <MemoryRouter initialEntries={["/events"]}>
      <AuthProvider>
        <EventsPage />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe("EventsPage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("loads upcoming events from GET /api/events and shows empty state when [] is returned", async () => {
    setupFetchRouter({
      eventsResponse: { ok: true, status: 200, data: UPCOMING_EVENTS },
    });

    const { unmount } = renderEventsPage();

    expect(await screen.findByText("Midnight Jazz Session")).toBeInTheDocument();
    expect(screen.getByText("Late Laughs Club")).toBeInTheDocument();
    unmount();

    setupFetchRouter({
      eventsResponse: { ok: true, status: 200, data: [] },
    });
    renderEventsPage();

    expect(
      await screen.findByText(/no (upcoming )?events/i)
    ).toBeInTheDocument();
  });

  it("filters by category pill via GET /api/events/search and resets to GET /api/events on All", async () => {
    const user = userEvent.setup();
    const fetchMock = setupFetchRouter({
      searchHandler: (url) => {
        if (url.includes("category=Music")) {
          return { ok: true, status: 200, data: [UPCOMING_EVENTS[0]] };
        }
        return { ok: true, status: 200, data: UPCOMING_EVENTS };
      },
    });

    renderEventsPage();
    expect(await screen.findByText("Late Laughs Club")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^music$/i }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) =>
          url.includes("/api/events/search") && url.includes("category=Music")
        )
      ).toBe(true);
    });
    expect(screen.getByText("Midnight Jazz Session")).toBeInTheDocument();
    expect(screen.queryByText("Late Laughs Club")).not.toBeInTheDocument();

    const eventsCallsBeforeAll = fetchMock.mock.calls.filter(([url]) =>
      url.endsWith("/api/events")
    ).length;

    await user.click(screen.getByRole("button", { name: /^all$/i }));

    await waitFor(() => {
      const eventsCallsAfterAll = fetchMock.mock.calls.filter(([url]) =>
        url.endsWith("/api/events")
      ).length;
      expect(eventsCallsAfterAll).toBeGreaterThan(eventsCallsBeforeAll);
    });
    expect(await screen.findByText("Late Laughs Club")).toBeInTheDocument();
  });

  it("queries GET /api/events/search with name, venue, min_price, and max_price filters", async () => {
    const user = userEvent.setup();
    const fetchMock = setupFetchRouter();

    renderEventsPage();
    expect(await screen.findByText("Midnight Jazz Session")).toBeInTheDocument();

    const filtersToggle = screen.queryByRole("button", { name: /filters/i });
    if (filtersToggle && !screen.queryByLabelText(/venue/i)) {
      await user.click(filtersToggle);
    }

    await user.type(screen.getByLabelText(/search/i), "jazz");
    await user.type(screen.getByLabelText(/venue/i), "Blue Note");
    await user.type(screen.getByLabelText(/min price/i), "200");
    await user.type(screen.getByLabelText(/max price/i), "800");

    await waitFor(
      () => {
        const searchUrls = fetchMock.mock.calls
          .map(([url]) => url)
          .filter((url) => url.includes("/api/events/search"));

        expect(
          searchUrls.some(
            (url) =>
              url.includes("name=jazz") &&
              url.includes("venue=Blue+Note") &&
              url.includes("min_price=200") &&
              url.includes("max_price=800")
          )
        ).toBe(true);
      },
      { timeout: 2000 }
    );
  });

  it("validates min_price > max_price and start_date > end_date inline without calling /api/events/search", async () => {
    const user = userEvent.setup();
    const fetchMock = setupFetchRouter();

    renderEventsPage();
    expect(await screen.findByText("Midnight Jazz Session")).toBeInTheDocument();

    const filtersToggle = screen.queryByRole("button", { name: /filters/i });
    if (filtersToggle && !screen.queryByLabelText(/min price/i)) {
      await user.click(filtersToggle);
    }

    await user.type(screen.getByLabelText(/min price/i), "1000");
    await user.type(screen.getByLabelText(/max price/i), "500");

    expect(await screen.findByRole("alert")).toBeInTheDocument();

    // Ensure no search request was fired with the inverted price range
    await new Promise((resolve) => setTimeout(resolve, 400));
    const invalidPriceSearch = fetchMock.mock.calls.some(
      ([url]) =>
        url.includes("/api/events/search") &&
        url.includes("min_price=1000") &&
        url.includes("max_price=500")
    );
    expect(invalidPriceSearch).toBe(false);

    // Clear price inputs and test inverted date range
    await user.clear(screen.getByLabelText(/min price/i));
    await user.clear(screen.getByLabelText(/max price/i));
    await user.type(screen.getByLabelText(/start date/i), "2026-12-25T20:00");
    await user.type(screen.getByLabelText(/end date/i), "2026-12-20T10:00");

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 400));
    const invalidDateSearch = fetchMock.mock.calls.some(
      ([url]) =>
        url.includes("/api/events/search") &&
        url.includes("start_date=") &&
        url.includes("end_date=")
    );
    expect(invalidDateSearch).toBe(false);
  });

  it("renders an inline error alert when GET /api/events fails", async () => {
    setupFetchRouter({
      eventsResponse: {
        ok: false,
        status: 500,
        data: { detail: "Database unavailable" },
      },
    });

    renderEventsPage();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/database unavailable/i);
  });
});
