import { describe, expect, it } from "vitest";
import { characterRing, isOverLimit } from "./character-ring";

/** Text of exactly this many characters. */
const ofLength = (length: number) => "a".repeat(length);

describe("characterRing", () => {
  it.each([
    [0, "empty"],
    [1, "normal"],
    [259, "normal"],
    [260, "near"],
    [280, "near"],
    [281, "over"],
  ])("with %i of 280 characters is %s", (length, tone) => {
    expect(characterRing(ofLength(length), 280).tone).toBe(tone);
  });

  it.each([
    [0, 0],
    [70, 0.25],
    [280, 1],
    [400, 1],
  ])("with %i of 280 characters fills %f of the ring", (length, filled) => {
    expect(characterRing(ofLength(length), 280).filled).toBe(filled);
  });

  it.each([
    [0, null],
    [259, null],
    [260, "20"],
    [280, "0"],
    [285, "−5"],
    [379, "−99"],
    [380, "−99+"],
    [1280, "−99+"],
  ])("with %i of 280 characters shows the count %s", (length, countLabel) => {
    expect(characterRing(ofLength(length), 280).countLabel).toBe(countLabel);
  });

  it.each([
    [0, null],
    [259, null],
    [260, "20 characters left"],
    [279, "1 character left"],
    [281, "1 character over the limit"],
    [1280, "1,000 characters over the limit"],
  ])("with %i of 280 characters tells screen readers %s", (length, spokenLabel) => {
    expect(characterRing(ofLength(length), 280).spokenLabel).toBe(spokenLabel);
  });

  it("ignores leading and trailing whitespace, as the server does", () => {
    expect(characterRing(`  ${ofLength(280)}\n\n`, 280).tone).toBe("near");
    expect(characterRing("   ", 280).tone).toBe("empty");
  });
});

describe("isOverLimit", () => {
  it.each([
    [ofLength(160), false],
    [ofLength(161), true],
    [` ${ofLength(160)} `, false],
  ])("for %j against 160 is %s", (text, over) => {
    expect(isOverLimit(text, 160)).toBe(over);
  });
});
