import { describe, expect, it } from "vitest";
import { containsLink } from "./links.js";

describe("containsLink", () => {
  it.each([
    ["ordinary text", "Lovely day for a walk by the sea"],
    ["sentences joined without a space", "That was fun.Next time bring snacks"],
    ["an abbreviation", "Bring snacks, e.g. crisps, etc."],
    ["a decimal number", "Only 3.50 for a coffee"],
    ["an ellipsis", "well...maybe"],
    ["a capitalised word after a full stop", "That was fun.Live long and prosper"],
  ])("accepts %s", (_case, text) => {
    expect(containsLink(text)).toBe(false);
  });

  it.each([
    ["a URL with a scheme", "see https://example.org/page"],
    ["a scheme in capitals", "HTTP://EXAMPLE.ORG"],
    ["a www address", "go to www.example.org"],
    ["a bare domain", "visit example.com today"],
    ["a bare domain with a path", "spam.io/win"],
    ["a subdomain", "shop.example.co.uk"],
    ["a domain in capitals", "Example.COM"],
    ["a short-link domain", "t.co/abc123"],
  ])("flags %s", (_case, text) => {
    expect(containsLink(text)).toBe(true);
  });
});
