/**
 * Top-level domains a bare domain ("example.com") is recognised by: in lower or upper case, but not
 * capitalised, so sentences joined without a space ("fun.Live long") pass. Common English words that are
 * also TLDs ("in", "it", "is", "us", "to") are left out, so text like "done.in the end" passes too.
 */
const LOWERCASE_TLDS = [
  "com", "net", "org", "info", "biz", "io", "ai", "app", "dev", "xyz", "ly", "gg", "tv", "site", "online",
  "shop", "store", "top", "club", "live", "tech", "link", "click", "co", "me", "be", "gl", "uk", "ca", "de",
  "fr", "ru", "cn", "au", "nl", "eu", "es", "jp", "br", "pl", "ch", "se",
];
const TLDS = [...LOWERCASE_TLDS, ...LOWERCASE_TLDS.map((tld) => tld.toUpperCase())];

/** Any URL with a scheme (https://…, ftp://…) or starting www., in any letter case. */
const ADDRESS_PATTERN = /\b[a-z][a-z0-9+.-]*:\/\/|\bwww\./i;
/** A bare domain, its last label a known TLD that isn't followed by more letters. Case-sensitive: see TLDS. */
const BARE_DOMAIN_PATTERN = new RegExp(String.raw`\b(?:[A-Za-z0-9-]+\.)+(?:${TLDS.join("|")})\b`);

/** Whether text contains a web link, with or without a scheme. Guests may not post links (PRD GU5). */
export function containsLink(text: string): boolean {
  return ADDRESS_PATTERN.test(text) || BARE_DOMAIN_PATTERN.test(text);
}

/** Who is creating a Post or Comment, as far as the link rule cares. */
export type ContentAuthor = { id: string; isGuest: boolean };

export const GUEST_LINK_MESSAGE = "Guests can't include links. Register to share links.";
