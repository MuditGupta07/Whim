import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthProvider, useAuth } from "../AuthContext";
import { TOKEN_STORAGE_KEY, apiRequest } from "../../lib/api";

function AuthHarness() {
  const { user, isAdmin, loading, login, register, logout } = useAuth();

  return (
    <div>
      <div data-testid="loading">{String(loading)}</div>
      <div data-testid="user">{user ? JSON.stringify(user) : "null"}</div>
      <div data-testid="is-admin">{String(isAdmin)}</div>
      <button
        type="button"
        onClick={() => login("alex@example.com", "password123")}
      >
        Trigger Login
      </button>
      <button
        type="button"
        onClick={() => register("Sam", "sam@example.com", "password123")}
      >
        Trigger Register
      </button>
      <button type="button" onClick={logout}>
        Trigger Logout
      </button>
      <button
        type="button"
        onClick={() => apiRequest("/api/events").catch(() => {})}
      >
        Trigger Protected Call
      </button>
    </div>
  );
}

describe("AuthContext", () => {
  let fetchMock;

  beforeEach(() => {
    localStorage.clear();
    fetchMock = vi.fn();
    globalThis.fetch = fetchMock;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("hydrates user session from stored token via GET /api/auth/me and sets isAdmin=false for standard user", async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, "stored-user-jwt");
    const mockUser = {
      id: 2,
      name: "Alex",
      email: "alex@example.com",
      role: "user",
    };

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue(mockUser),
    });

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("false");
    });

    expect(screen.getByTestId("user")).toHaveTextContent(
      JSON.stringify(mockUser)
    );
    expect(screen.getByTestId("is-admin")).toHaveTextContent("false");

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/auth\/me$/);
    expect(init.headers.Authorization).toBe("Bearer stored-user-jwt");
  });

  it("sets isAdmin=true when hydrated user has role admin", async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, "stored-admin-jwt");
    const mockAdmin = {
      id: 1,
      name: "Admin",
      email: "admin@whim.local",
      role: "admin",
    };

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue(mockAdmin),
    });

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("false");
    });

    expect(screen.getByTestId("user")).toHaveTextContent(
      JSON.stringify(mockAdmin)
    );
    expect(screen.getByTestId("is-admin")).toHaveTextContent("true");
  });

  it("clears stored token and sets user to null when /api/auth/me returns 401 on boot", async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, "expired-jwt");

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: vi.fn().mockResolvedValue({ detail: "Token expired" }),
    });

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("false");
    });

    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    expect(screen.getByTestId("user")).toHaveTextContent("null");
    expect(screen.getByTestId("is-admin")).toHaveTextContent("false");
  });

  it("login stores access_token in localStorage and updates user and isAdmin", async () => {
    const user = userEvent.setup();
    const adminUser = {
      id: 1,
      name: "Admin",
      email: "admin@whim.local",
      role: "admin",
    };

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({
        access_token: "fresh-jwt-token",
        token_type: "bearer",
        user: adminUser,
      }),
    });

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("false");
    });

    await user.click(screen.getByRole("button", { name: "Trigger Login" }));

    await waitFor(() => {
      expect(screen.getByTestId("user")).toHaveTextContent(
        JSON.stringify(adminUser)
      );
    });

    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe("fresh-jwt-token");
    expect(screen.getByTestId("is-admin")).toHaveTextContent("true");

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/auth\/login$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      email: "alex@example.com",
      password: "password123",
    });
  });

  it("register calls /api/auth/register then logs in via /api/auth/login and stores token", async () => {
    const user = userEvent.setup();
    const registeredUser = {
      id: 7,
      name: "Sam",
      email: "sam@example.com",
      role: "user",
    };

    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: vi.fn().mockResolvedValue(registeredUser),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({
          access_token: "registered-jwt-token",
          token_type: "bearer",
          user: registeredUser,
        }),
      });

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("false");
    });

    await user.click(screen.getByRole("button", { name: "Trigger Register" }));

    await waitFor(() => {
      expect(screen.getByTestId("user")).toHaveTextContent(
        JSON.stringify(registeredUser)
      );
    });

    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe("registered-jwt-token");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/register$/);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      name: "Sam",
      email: "sam@example.com",
      password: "password123",
    });
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/auth\/login$/);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      email: "sam@example.com",
      password: "password123",
    });
  });

  it("logout clears stored token and resets user to null", async () => {
    const user = userEvent.setup();
    localStorage.setItem(TOKEN_STORAGE_KEY, "active-jwt");
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({
        id: 2,
        name: "Alex",
        email: "alex@example.com",
        role: "user",
      }),
    });

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("user")).toHaveTextContent("alex@example.com");
    });

    await user.click(screen.getByRole("button", { name: "Trigger Logout" }));

    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    expect(screen.getByTestId("user")).toHaveTextContent("null");
    expect(screen.getByTestId("is-admin")).toHaveTextContent("false");
  });

  it("clears token and resets user when an authenticated apiRequest receives 401", async () => {
    const user = userEvent.setup();
    localStorage.setItem(TOKEN_STORAGE_KEY, "valid-at-boot-jwt");

    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({
          id: 2,
          name: "Alex",
          email: "alex@example.com",
          role: "user",
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: vi.fn().mockResolvedValue({ detail: "Signature has expired" }),
      });

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("user")).toHaveTextContent("alex@example.com");
    });

    await user.click(
      screen.getByRole("button", { name: "Trigger Protected Call" })
    );

    await waitFor(() => {
      expect(screen.getByTestId("user")).toHaveTextContent("null");
    });

    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    expect(screen.getByTestId("is-admin")).toHaveTextContent("false");
  });
});
