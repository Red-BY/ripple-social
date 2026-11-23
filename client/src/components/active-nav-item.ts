import { profilePath } from "@/lib/profiles";

export type NavItemKey = "home" | "users" | "requests" | "profile";

/** Whether the path is this one or somewhere under it. */
function isAtOrUnder(pathname: string, path: string): boolean {
  return pathname === path || pathname.startsWith(`${path}/`);
}

/**
 * Which nav item a page belongs to, for the signed-in User: their own Profile pages are Profile, even though
 * every Profile lives under the Users index; anyone else's is Users. Pages like a Post belong to none.
 */
export function activeNavItem(pathname: string, username: string): NavItemKey | null {
  if (pathname === "/") return "home";
  if (isAtOrUnder(pathname, profilePath(username)) || isAtOrUnder(pathname, "/profile")) return "profile";
  if (isAtOrUnder(pathname, "/users")) return "users";
  if (isAtOrUnder(pathname, "/requests")) return "requests";
  return null;
}
