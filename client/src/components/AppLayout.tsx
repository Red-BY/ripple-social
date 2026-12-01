import type { QueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import { Home, Inbox, LogOut, User, Users, Waves, type LucideIcon } from "lucide-react";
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
          icon={Inbox}
          label="Requests"
          preload={preloadFollowRequests}
          badge={badge}
        />
        <NavItem
          to={profilePath(user!.username)}
          active={active === "profile"}
          icon={User}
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
  /** A pending count: shows a dot on the icon, and is read out after the label. */
  badge?: string | null;
};

/**
 * A nav link, highlighted when `active`: just its icon on a phone, icon and label from `sm` up.
 * A `badge` shows as a small dot just up and out from the icon's top-right corner at every
 * width, out of the flow, so it appearing never moves the nav items. Its position (--dot-x,
 * --dot-y, in the icon's own pixels) is fitted to Inbox, on Requests, the only item with one.
 * The icon is masked with a 1px gap around the dot rather than the dot wearing a ring, so
 * whatever is behind (the see-through bar, the hover background) shows in the gap. The count
 * itself is only read out, last in the link, so its name reads "Requests 3 pending".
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
      <span className={cn("relative inline-flex", badge && "[--dot-x:16px] [--dot-y:3px] sm:[--dot-x:13px] sm:[--dot-y:2px]")}>
        <Icon
          className={cn(
            "size-5 sm:size-4",
            badge &&
              "[mask-image:radial-gradient(circle_at_var(--dot-x)_var(--dot-y),transparent_4px,black_4.5px)]",
          )}
          aria-hidden
        />
        {badge && (
          <span
            aria-hidden
            className="absolute top-[calc(var(--dot-y)_-_3px)] left-[calc(var(--dot-x)_-_3px)] size-1.5 rounded-full bg-primary"
          />
        )}
      </span>
      <span className="sr-only sm:not-sr-only">{label}</span>
      {badge && <span className="sr-only"> {badge} pending</span>}
    </Link>
  );
}
