import type { QueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import { Home, LogOut, UserRound, Users, UserPlus, Waves, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { activeNavItem } from "@/components/active-nav-item";
import { formatBadgeCount } from "@/components/badge-count";
import { usePreloadOnIntent } from "@/components/PreloadLinks";
import { useRequestCount } from "@/components/request-count";
import { Button } from "@/components/ui/button";
import { preloadFollowRequests, preloadDiscoverFeed, preloadProfile, preloadUsers } from "@/lib/preload";
import { profilePath } from "@/lib/profiles";
import { ThemeToggle } from "@/theme/ThemeToggle";

/** The navigation bar above every signed-in page. */
export function AppLayout() {
  return (
    <div className="min-h-svh">
      <Navigation />
      <Outlet />
    </div>
  );
}

function Navigation() {
  const { user, signOut } = useAuth();
  const badge = formatBadgeCount(useRequestCount());
  const active = activeNavItem(useLocation().pathname, user!.username);
  const logoIntent = usePreloadOnIntent(preloadDiscoverFeed);

  return (
    <header className="sticky top-0 z-10 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <nav aria-label="Main" className="mx-auto flex h-14 w-full max-w-2xl items-center gap-0.5 px-2 sm:gap-1 sm:px-4">
        <NavLink to="/" end className="mr-auto flex items-center gap-1.5 rounded-md px-2 py-1 text-lg font-semibold" {...logoIntent}>
          <Waves className="size-5 text-primary" aria-hidden />
          Ripple
        </NavLink>
        <NavItem to="/" active={active === "home"} icon={Home} label="Home" preload={preloadDiscoverFeed} />
        <NavItem to="/users" active={active === "users"} icon={Users} label="Users" preload={preloadUsers} />
        <NavItem
          to="/requests"
          active={active === "requests"}
          icon={UserPlus}
          label="Requests"
          preload={preloadFollowRequests}
          badge={
            badge && (
              <span
                className="block min-w-4 rounded-full bg-primary px-1 text-center text-[0.65rem] leading-4 font-medium text-primary-foreground ring-2 ring-background"
              >
                {badge}
                <span className="sr-only"> pending</span>
              </span>
            )
          }
        />
        <NavItem
          to={profilePath(user!.username)}
          active={active === "profile"}
          icon={UserRound}
          label="Profile"
          preload={(client) => preloadProfile(client, user!.username)}
        />
        <ThemeToggle className="text-muted-foreground" />
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          aria-label="Sign out"
          title="Sign out"
          onClick={() => void signOut()}
        >
          <LogOut />
        </Button>
      </nav>
    </header>
  );
}

type NavItemProps = {
  to: string;
  active: boolean;
  icon: LucideIcon;
  label: string;
  /** Starts loading the linked page when someone looks likely to open it (ADR-0004). */
  preload: (client: QueryClient) => void;
  badge?: ReactNode;
};

/**
 * A nav link, highlighted when `active`: just its icon on a phone, icon and label from `sm` up.
 * A `badge` sits at the icon's top-right corner at every width, out of the flow, so it
 * appearing or changing never moves the nav items. From `sm` up it rises above the icon,
 * clear of the label. It stays last in the link so its name reads "Requests 3 pending".
 * Like a link in page content, it starts loading its page on intent (`preload`).
 */
function NavItem({ to, active, icon: Icon, label, preload, badge }: NavItemProps) {
  const intent = usePreloadOnIntent(preload);
  return (
    <Link
      to={to}
      {...intent}
      title={label}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-md px-2 text-sm transition-colors hover:bg-accent sm:px-2.5",
        active ? "font-semibold text-foreground" : "text-muted-foreground",
      )}
    >
      <Icon className="size-5 sm:size-4" aria-hidden />
      <span className="sr-only sm:not-sr-only">{label}</span>
      {badge && (
        <span className="absolute -top-0.5 -right-0.5 sm:-top-1.5 sm:right-auto sm:left-4.5">{badge}</span>
      )}
    </Link>
  );
}
