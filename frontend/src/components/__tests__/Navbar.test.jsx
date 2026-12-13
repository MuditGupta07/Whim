import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../../context/AuthContext";
import { TOKEN_STORAGE_KEY } from "../../lib/api";
import Navbar from "../Navbar";

function renderNavbar(profile) {
  localStorage.setItem(TOKEN_STORAGE_KEY, "valid-jwt");
  globalThis.fetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: vi.fn().mockResolvedValue(profile),
  });

  return render(
    <MemoryRouter initialEntries={["/events"]}>
      <AuthProvider>
        <Navbar />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe("Navbar", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("renders Discover, My Bookings, and Sign out for standard user without Admin link", async () => {
    renderNavbar({
      id: 2,
      name: "Alex",
      email: "alex@example.com",
      role: "user",
    });

    const discoverLink = await screen.findByRole("link", { name: /discover/i });
    const bookingsLink = screen.getByRole("link", { name: /my bookings/i });
    const signOutBtn = screen.getByRole("button", { name: /sign out/i });

    expect(discoverLink).toHaveAttribute("href", "/events");
    expect(bookingsLink).toHaveAttribute("href", "/bookings");
    expect(signOutBtn).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /admin/i })).not.toBeInTheDocument();
  });

  it("renders the Admin link for admin users", async () => {
    renderNavbar({
      id: 1,
      name: "Admin",
      email: "admin@whim.local",
      role: "admin",
    });

    const adminLink = await screen.findByRole("link", { name: /admin/i });
    expect(adminLink).toHaveAttribute("href", "/admin");
  });

  it("logs out and clears stored token when Sign out is clicked", async () => {
    const user = userEvent.setup();
    renderNavbar({
      id: 2,
      name: "Alex",
      email: "alex@example.com",
      role: "user",
    });

    const signOutBtn = await screen.findByRole("button", { name: /sign out/i });
    await user.click(signOutBtn);

    await waitFor(() => {
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    });
  });
});
