import { NavLink, Outlet } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { formatBadgeCount } from "@/components/badge-count";
import { RequestCountProvider, useRequestCount } from "@/components/request-count";
import { Button } from "@/components/ui/button";
import { profilePath } from "@/lib/profiles";

/** The navigation bar above every signed-in page. */
export function AppLayout() {
  return (
    <RequestCountProvider>
      <Navigation />
      <Outlet />
    </RequestCountProvider>
  );
}

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm hover:bg-accent ${
    isActive ? "font-semibold text-foreground" : "text-muted-foreground"
  }`;

function Navigation() {
  const { user, signOut } = useAuth();
  const { count } = useRequestCount();
  const badge = formatBadgeCount(count);

  return (
    <header className="border-b">
      <nav className="mx-auto flex w-full max-w-2xl flex-wrap items-center gap-1 px-4 py-2">
        <NavLink to="/" end className="mr-auto text-lg font-semibold">
          Ripple
        </NavLink>
        <NavLink to="/users" className={linkClass}>
          Users
        </NavLink>
        <NavLink to="/requests" className={linkClass}>
          Requests
          {badge && (
            <span
              className="min-w-5 rounded-full bg-primary px-1.5 text-center text-xs font-medium text-primary-foreground"
              aria-label={`${count} pending`}
            >
              {badge}
            </span>
          )}
        </NavLink>
        <NavLink to={profilePath(user!.username)} className={linkClass}>
          Profile
        </NavLink>
        <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => void signOut()}>
          Sign out
        </Button>
      </nav>
    </header>
  );
}
