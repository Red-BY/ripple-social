import { describe, expect, it } from "vitest";
import { formatCommentCount } from "./comment-count";

describe("formatCommentCount", () => {
  it.each([
    [0, "No Comments"],
    [1, "1 Comment"],
    [2, "2 Comments"],
    [1234, "1,234 Comments"],
  ])("labels %i as %s", (count, label) => {
    expect(formatCommentCount(count)).toBe(label);
  });
});
