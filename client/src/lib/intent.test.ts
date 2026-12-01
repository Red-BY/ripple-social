import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createIntent } from "./intent";

let intents: number;
let intent: ReturnType<typeof createIntent>;
beforeEach(() => {
  vi.useFakeTimers();
  intents = 0;
  intent = createIntent(() => intents++);
});
afterEach(() => {
  intent.dispose();
  vi.useRealTimers();
});

describe("createIntent", () => {
  it("starts once a mouse pointer has rested on the link for about 80ms", () => {
    intent.pointerEntered("mouse");
    vi.advanceTimersByTime(79);
    expect(intents).toBe(0);
    vi.advanceTimersByTime(1);
    expect(intents).toBe(1);
  });

  it("starts nothing for a pointer sweeping across the link", () => {
    intent.pointerEntered("mouse");
    vi.advanceTimersByTime(40);
    intent.pointerLeft();
    vi.advanceTimersByTime(200);
    expect(intents).toBe(0);
  });

  it("starts straight away on the first touch or on keyboard focus", () => {
    intent.pointerEntered("touch");
    expect(intents).toBe(1);
    intent.focused();
    expect(intents).toBe(2);
  });

  it("starts nothing after the link is gone", () => {
    intent.pointerEntered("pen");
    intent.dispose();
    vi.advanceTimersByTime(200);
    expect(intents).toBe(0);
  });
});
