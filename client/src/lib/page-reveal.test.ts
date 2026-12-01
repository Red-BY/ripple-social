import { describe, expect, it } from "vitest";
import { pageRevealStatus, rememberedLoadStatus } from "./page-reveal";

// The main load is what the page is about (a Profile, a Post); the part loads alongside it (its Posts, its Comments).
describe("pageRevealStatus", () => {
  it("keeps loading while the main load has arrived but its part hasn't, so they reveal together", () => {
    expect(pageRevealStatus({ main: "loaded", part: "loading", revealed: false })).toBe("loading");
  });

  it("shows the main load's error as soon as it fails, without waiting on the part", () => {
    expect(pageRevealStatus({ main: "error", part: "loading", revealed: false })).toBe("mainError");
    expect(pageRevealStatus({ main: "error", part: "loaded", revealed: false })).toBe("mainError");
    expect(pageRevealStatus({ main: "error", part: "error", revealed: false })).toBe("mainError");
  });

  it("keeps loading while the part has arrived but the main load hasn't", () => {
    expect(pageRevealStatus({ main: "loading", part: "loaded", revealed: false })).toBe("loading");
    expect(pageRevealStatus({ main: "loading", part: "error", revealed: false })).toBe("loading");
  });

  it("reveals the main content with its part, or with the part's error when only the part failed", () => {
    expect(pageRevealStatus({ main: "loaded", part: "loaded", revealed: false })).toBe("ready");
    expect(pageRevealStatus({ main: "loaded", part: "error", revealed: false })).toBe("ready");
  });

  it("keeps revealed main content up while only its part loads again (Try again on the part's error)", () => {
    expect(pageRevealStatus({ main: "loaded", part: "loading", revealed: true })).toBe("ready");
  });
});

describe("rememberedLoadStatus", () => {
  it("counts remembered content as loaded, even while it refreshes or after a refresh failed", () => {
    expect(rememberedLoadStatus({ data: "post", status: "success" })).toBe("loaded");
    expect(rememberedLoadStatus({ data: "post", status: "error" })).toBe("loaded");
  });

  it("is loading or failed only while there's nothing remembered to show", () => {
    expect(rememberedLoadStatus({ data: undefined, status: "pending" })).toBe("loading");
    expect(rememberedLoadStatus({ data: undefined, status: "error" })).toBe("error");
  });
});
