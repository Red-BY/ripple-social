import { describe, expect, it } from "vitest";
import { containsBannedText } from "./moderation.js";

describe("containsBannedText", () => {
  it("accepts ordinary text", () => {
    expect(containsBannedText("Lovely day for a walk by the sea")).toBe(false);
  });

  it("flags English profanity", () => {
    expect(containsBannedText("what the fuck")).toBe(true);
  });

  it("flags profanity disguised with look-alike characters", () => {
    expect(containsBannedText("sh1tposter")).toBe(true);
  });

  it("does not flag innocent words that contain a profane substring", () => {
    expect(containsBannedText("Greetings from Scunthorpe, said the assassin")).toBe(false);
  });

  it("flags terms from the repo blocklist", () => {
    expect(containsBannedText("just kys")).toBe(true);
  });

  it("treats underscores as word breaks, as Usernames use them", () => {
    expect(containsBannedText("kys_now")).toBe(true);
  });
});
