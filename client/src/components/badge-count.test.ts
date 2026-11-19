import { describe, expect, it } from "vitest";
import { formatBadgeCount } from "./badge-count";

describe("formatBadgeCount", () => {
  it("shows nothing when there is nothing pending", () => {
    expect(formatBadgeCount(0)).toBeNull();
  });

  it("shows counts up to 99 as they are", () => {
    expect(formatBadgeCount(1)).toBe("1");
    expect(formatBadgeCount(99)).toBe("99");
  });

  it("caps larger counts at 99+ so the badge stays small", () => {
    expect(formatBadgeCount(100)).toBe("99+");
  });
});
