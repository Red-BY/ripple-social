import { describe, expect, it } from "vitest";
import { formatLikeCount, toggledLike } from "./likes";

describe("toggledLike", () => {
  it("Likes a Post or Comment the User hadn't Liked, counting the new Like", () => {
    expect(toggledLike({ likeCount: 2, likedByMe: false })).toEqual({ likeCount: 3, likedByMe: true });
  });

  it("removes the User's Like, taking it off the count", () => {
    expect(toggledLike({ likeCount: 3, likedByMe: true })).toEqual({ likeCount: 2, likedByMe: false });
  });
});

describe("formatLikeCount", () => {
  it.each([
    [0, "No Likes"],
    [1, "1 Like"],
    [2, "2 Likes"],
    [1234, "1,234 Likes"],
  ])("labels %i as %s", (count, label) => {
    expect(formatLikeCount(count)).toBe(label);
  });
});
