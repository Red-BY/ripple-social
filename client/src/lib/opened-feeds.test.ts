import { describe, expect, it } from "vitest";
import { openedFeeds } from "./opened-feeds";

describe("openedFeeds", () => {
  it("renders only the Feed on screen on the first visit, so the other is never fetched", () => {
    expect(openedFeeds([], "discover")).toEqual(["discover"]);
    expect(openedFeeds([], "following")).toEqual(["following"]);
  });

  it("keeps a Feed rendered after switching away from it, and doesn't render one twice when switching back", () => {
    const both = openedFeeds(openedFeeds([], "following"), "discover");
    expect(both).toEqual(["discover", "following"]);
    expect(openedFeeds(both, "following")).toEqual(["discover", "following"]);
  });

  it("hands back the very same Feeds when the one on screen is already open, so the page knows nothing changed", () => {
    const opened = openedFeeds([], "discover");
    expect(openedFeeds(opened, "discover")).toBe(opened);
  });
});
