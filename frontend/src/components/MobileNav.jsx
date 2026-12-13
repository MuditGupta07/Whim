import { NavLink } from "react-router-dom";
import { CalendarDays, LogOut, ShieldCheck, Ticket } from "lucide-react";
import { useAuth } from "../context/AuthContext";

function mobileItemClass({ isActive }) {
  return [
    "flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors",
    isActive ? "text-lime-electric" : "text-cloud/65 hover:text-cloud",
  ].join(" ");
}

export function MobileNav() {
  const { isAdmin, logout } = useAuth();

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-graphite bg-midnight/95 backdrop-blur-sm"
    >
      <div className="flex items-center justify-around px-2">
        <NavLink to="/events" className={mobileItemClass}>
          <CalendarDays className="h-5 w-5" aria-hidden="true" />
          <span>Discover</span>
        </NavLink>
        <NavLink to="/bookings" className={mobileItemClass}>
          <Ticket className="h-5 w-5" aria-hidden="true" />
          <span>Bookings</span>
        </NavLink>
        {isAdmin && (
          <NavLink to="/admin" className={mobileItemClass}>
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <span>Admin</span>
          </NavLink>
        )}
        <button
          type="button"
          onClick={logout}
          className="flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium text-cloud/65 hover:text-coral-pop transition-colors"
        >
          <LogOut className="h-5 w-5" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </nav>
  );
}

export default MobileNav;
