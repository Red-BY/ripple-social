import { describe, expect, it } from "vitest";
import { initials } from "./initials";

describe("initials", () => {
  it.each([
    ["Ada Lovelace", "AL"],
    ["ada", "A"],
    ["  grace   brewster murray hopper ", "GH"],
    ["Ada_Lovelace", "AL"],
    ["émile zola", "ÉZ"],
    ["😀 Smile", "😀S"],
  ])("turns %j into %j", (displayName, expected) => {
    expect(initials(displayName)).toBe(expected);
  });
});
