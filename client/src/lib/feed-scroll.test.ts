import { describe, expect, it } from "vitest";
import { feedScrollTarget } from "./feed-scroll";

// The window scroll at which the sticky Feed tabs pin, below the header.
const pinned = 24;

describe("feedScrollTarget", () => {
  it("shows the top of a Feed opened for the first time, with the tabs pinned, when the reader was deep in the other", () => {
    expect(feedScrollTarget({ remembered: undefined, current: 3000, pinned })).toBe(pinned);
  });

  it("doesn't jump the page when opening a Feed for the first time from above the pinned tabs", () => {
    expect(feedScrollTarget({ remembered: undefined, current: 0, pinned })).toBe(0);
    expect(feedScrollTarget({ remembered: undefined, current: 10, pinned })).toBe(10);
  });

  it("returns the reader to where they left a Feed deep in its Posts, wherever they are in the other", () => {
    expect(feedScrollTarget({ remembered: 1800, current: 3000, pinned })).toBe(1800);
    expect(feedScrollTarget({ remembered: 1800, current: 500, pinned })).toBe(1800);
    expect(feedScrollTarget({ remembered: 1800, current: 0, pinned })).toBe(1800);
  });

  it("treats a Feed left above its pinned tabs as at its top, since both Feeds share what's above them", () => {
    expect(feedScrollTarget({ remembered: 10, current: 0, pinned })).toBe(0);
    expect(feedScrollTarget({ remembered: 10, current: 3000, pinned })).toBe(pinned);
    expect(feedScrollTarget({ remembered: pinned, current: 3000, pinned })).toBe(pinned);
  });
});
