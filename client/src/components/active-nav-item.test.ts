import { describe, expect, it } from "vitest";
import { activeNavItem } from "./active-nav-item";

describe("activeNavItem", () => {
  it.each([
    ["/", "home"],
    ["/users", "users"],
    ["/users/someone", "users"],
    ["/users/someone/followers", "users"],
    ["/users/me", "profile"],
    ["/users/me/followers", "profile"],
    ["/profile/edit", "profile"],
    ["/users/meg", "users"],
    ["/requests", "requests"],
    ["/posts/123", null],
  ])("on %s for @me is %s", (pathname, item) => {
    expect(activeNavItem(pathname, "me")).toBe(item);
  });
});
