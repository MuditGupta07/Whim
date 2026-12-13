import { NavLink } from "react-router-dom";
import { CalendarDays, LogOut, ShieldCheck, Ticket } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import WhimLogo from "./WhimLogo.jsx";

function navLinkClass({ isActive }) {
  return [
    "inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
    isActive
      ? "bg-lime-electric text-midnight font-semibold"
      : "text-cloud/75 hover:bg-graphite/70 hover:text-cloud",
  ].join(" ");
}

export function Navbar() {
  const { user, isAdmin, logout } = useAuth();

  return (
    <header className="sticky top-0 z-30 border-b border-graphite bg-midnight/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <NavLink to="/events" className="shrink-0 focus:outline-none">
          <WhimLogo variant="full" />
        </NavLink>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-2"
        >
          <NavLink to="/events" className={navLinkClass}>
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            Discover
          </NavLink>
          <NavLink to="/bookings" className={navLinkClass}>
            <Ticket className="h-4 w-4" aria-hidden="true" />
            My Bookings
          </NavLink>
          {isAdmin && (
            <NavLink to="/admin" className={navLinkClass}>
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Admin
            </NavLink>
          )}
        </nav>

        <div className="flex items-center gap-3">
          {user && (
            <div className="hidden sm:flex items-center gap-2 rounded-full border border-graphite bg-surface px-3 py-1 text-xs text-cloud/85">
              <span className="max-w-[140px] truncate font-medium">
                {user.name || user.email}
              </span>
              {isAdmin && (
                <span className="rounded-full bg-ultraviolet/20 px-2 py-0.5 font-display text-[10px] font-semibold uppercase tracking-wider text-ultraviolet">
                  Admin
                </span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-full border border-graphite bg-surface px-3.5 py-1.5 text-xs font-medium text-cloud/85 hover:border-coral-pop/60 hover:text-coral-pop transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
}

export default Navbar;
