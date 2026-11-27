import { describe, expect, it } from "vitest";
import { loadingDisplay } from "./loading-display";

describe("loadingDisplay", () => {
  it("shows nothing for the first 200ms of loading, then the skeleton", () => {
    expect(loadingDisplay({ startedAt: 1000, finishedAt: null }, 1150)).toEqual({ show: "nothing", until: 1200 });
  });

  it("keeps the skeleton up while a slow load is still going", () => {
    expect(loadingDisplay({ startedAt: 1000, finishedAt: null }, 1200)).toEqual({ show: "skeleton", until: null });
    expect(loadingDisplay({ startedAt: 1000, finishedAt: null }, 5000)).toEqual({ show: "skeleton", until: null });
  });

  it("goes straight to the content when it arrives before the skeleton would have", () => {
    expect(loadingDisplay({ startedAt: 1000, finishedAt: 1120 }, 1120)).toEqual({ show: "content", until: null });
    expect(loadingDisplay({ startedAt: 1000, finishedAt: 1199 }, 1400)).toEqual({ show: "content", until: null });
  });

  it("holds a skeleton that has appeared for at least 300ms, even once the content has arrived", () => {
    // The skeleton appeared at 1200 and the content arrived 50ms later: it waits until 1500.
    expect(loadingDisplay({ startedAt: 1000, finishedAt: 1250 }, 1250)).toEqual({ show: "skeleton", until: 1500 });
    expect(loadingDisplay({ startedAt: 1000, finishedAt: 1250 }, 1500)).toEqual({ show: "content", until: null });
  });

  it("counts content arriving just as the skeleton appears as a slow load, holding the skeleton", () => {
    expect(loadingDisplay({ startedAt: 1000, finishedAt: 1200 }, 1200)).toEqual({ show: "skeleton", until: 1500 });
  });

  it("shows the content as soon as it arrives once the skeleton has been up for 300ms", () => {
    expect(loadingDisplay({ startedAt: 1000, finishedAt: 2000 }, 2000)).toEqual({ show: "content", until: null });
  });
});
