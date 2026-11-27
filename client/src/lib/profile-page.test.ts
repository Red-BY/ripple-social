import { describe, expect, it } from "vitest";
import { profilePageStatus } from "./profile-page";

describe("profilePageStatus", () => {
  it("keeps loading while the Profile has arrived but its Posts haven't, so they reveal together", () => {
    expect(profilePageStatus({ profile: "loaded", posts: "loading", revealed: false })).toBe("loading");
  });

  it("shows the Profile's error as soon as the Profile fails, without waiting on its Posts", () => {
    expect(profilePageStatus({ profile: "error", posts: "loading", revealed: false })).toBe("profileError");
    expect(profilePageStatus({ profile: "error", posts: "loaded", revealed: false })).toBe("profileError");
    expect(profilePageStatus({ profile: "error", posts: "error", revealed: false })).toBe("profileError");
  });

  it("keeps loading while the Posts have arrived but the Profile hasn't", () => {
    expect(profilePageStatus({ profile: "loading", posts: "loaded", revealed: false })).toBe("loading");
    expect(profilePageStatus({ profile: "loading", posts: "error", revealed: false })).toBe("loading");
  });

  it("reveals the header with its Posts, or with their error when only the Posts failed", () => {
    expect(profilePageStatus({ profile: "loaded", posts: "loaded", revealed: false })).toBe("ready");
    expect(profilePageStatus({ profile: "loaded", posts: "error", revealed: false })).toBe("ready");
  });

  it("keeps a revealed header up while only its Posts load again (Try again on their error)", () => {
    expect(profilePageStatus({ profile: "loaded", posts: "loading", revealed: true })).toBe("ready");
  });
});
