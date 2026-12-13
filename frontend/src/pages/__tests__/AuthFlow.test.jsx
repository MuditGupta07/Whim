import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "../../context/AuthContext";
import { AdminRoute, ProtectedRoute } from "../../components/ProtectedRoute";
import { TOKEN_STORAGE_KEY } from "../../lib/api";
import LoginPage from "../LoginPage";
import RegisterPage from "../RegisterPage";

function renderWithRoutes(initialEntries) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/events"
            element={
              <ProtectedRoute>
                <div>Events Page Content</div>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <div>Admin Dashboard Content</div>
              </AdminRoute>
            }
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe("AuthFlow, Route Guards, LoginPage, and RegisterPage", () => {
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

  it("ProtectedRoute redirects unauthenticated visitors from /events to /login", async () => {
    renderWithRoutes(["/events"]);

    expect(
      await screen.findByRole("button", { name: /sign in/i })
    ).toBeInTheDocument();
    expect(screen.queryByText("Events Page Content")).not.toBeInTheDocument();
  });

  it("AdminRoute redirects authenticated non-admin user from /admin to /events", async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, "user-jwt");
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

    renderWithRoutes(["/admin"]);

    expect(await screen.findByText("Events Page Content")).toBeInTheDocument();
    expect(
      screen.queryByText("Admin Dashboard Content")
    ).not.toBeInTheDocument();
  });

  it("AdminRoute renders admin content for authenticated admin user", async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, "admin-jwt");
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({
        id: 1,
        name: "Admin",
        email: "admin@whim.local",
        role: "admin",
      }),
    });

    renderWithRoutes(["/admin"]);

    expect(
      await screen.findByText("Admin Dashboard Content")
    ).toBeInTheDocument();
  });

  it("LoginPage submits credentials to POST /api/auth/login and navigates to /events", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({
        access_token: "login-jwt",
        token_type: "bearer",
        user: {
          id: 2,
          name: "Alex",
          email: "alex@example.com",
          role: "user",
        },
      }),
    });

    renderWithRoutes(["/login"]);

    await user.type(screen.getByLabelText(/email/i), "alex@example.com");
    await user.type(screen.getByLabelText(/password/i), "secret123");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByText("Events Page Content")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/login$/);
  });

  it("LoginPage displays 401 credential error inline without redirecting", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: vi.fn().mockResolvedValue({ detail: "Invalid email or password" }),
    });

    renderWithRoutes(["/login"]);

    await user.type(screen.getByLabelText(/email/i), "alex@example.com");
    await user.type(screen.getByLabelText(/password/i), "wrongpass");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(
      await screen.findByText("Invalid email or password")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /sign in/i })
    ).toBeInTheDocument();
    expect(screen.queryByText("Events Page Content")).not.toBeInTheDocument();
  });

  it("RegisterPage rejects password shorter than 8 characters inline without calling fetch", async () => {
    const user = userEvent.setup();

    renderWithRoutes(["/register"]);

    await user.type(screen.getByLabelText(/name/i), "Sam");
    await user.type(screen.getByLabelText(/email/i), "sam@example.com");
    await user.type(screen.getByLabelText(/password/i), "short");
    await user.click(
      screen.getByRole("button", { name: /create account|register|sign up/i })
    );

    expect(await screen.findByText(/8 characters/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("RegisterPage submits valid registration, logs in, and navigates to /events", async () => {
    const user = userEvent.setup();
    const createdUser = {
      id: 7,
      name: "Sam",
      email: "sam@example.com",
      role: "user",
    };

    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: vi.fn().mockResolvedValue(createdUser),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({
          access_token: "reg-jwt",
          token_type: "bearer",
          user: createdUser,
        }),
      });

    renderWithRoutes(["/register"]);

    await user.type(screen.getByLabelText(/name/i), "Sam");
    await user.type(screen.getByLabelText(/email/i), "sam@example.com");
    await user.type(screen.getByLabelText(/password/i), "password123");
    await user.click(
      screen.getByRole("button", { name: /create account|register|sign up/i })
    );

    expect(await screen.findByText("Events Page Content")).toBeInTheDocument();
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/register$/);
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/auth\/login$/);
  });

  it("RegisterPage displays 409 duplicate email error inline", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: vi.fn().mockResolvedValue({ detail: "Email already registered" }),
    });

    renderWithRoutes(["/register"]);

    await user.type(screen.getByLabelText(/name/i), "Sam");
    await user.type(screen.getByLabelText(/email/i), "sam@example.com");
    await user.type(screen.getByLabelText(/password/i), "password123");
    await user.click(
      screen.getByRole("button", { name: /create account|register|sign up/i })
    );

    expect(
      await screen.findByText("Email already registered")
    ).toBeInTheDocument();
    expect(screen.queryByText("Events Page Content")).not.toBeInTheDocument();
  });
});
