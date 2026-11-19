import { describe, expect, it } from "vitest";
import { formatPostTime } from "./post-time";

describe("formatPostTime", () => {
  const now = new Date("2026-11-19T12:00:00Z");

  it.each([
    ["30 seconds ago", "2026-11-19T11:59:30Z", "now"],
    ["a few minutes ago", "2026-11-19T11:55:00Z", "5m"],
    ["59 minutes ago", "2026-11-19T11:01:00Z", "59m"],
    ["a few hours ago", "2026-11-19T09:00:00Z", "3h"],
    ["a couple of days ago", "2026-11-17T12:00:00Z", "2d"],
    ["earlier this year", "2026-03-05T12:00:00Z", "Mar 5"],
    ["in an earlier year", "2025-11-03T12:00:00Z", "Nov 3, 2025"],
    ["slightly in the future (clock skew)", "2026-11-19T12:00:05Z", "now"],
  ])("shows a Post made %s as %j", (_case, createdAt, expected) => {
    expect(formatPostTime(createdAt, now)).toBe(expected);
  });
});
