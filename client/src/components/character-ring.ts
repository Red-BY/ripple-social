/** How many characters are left when the ring turns from normal to near the limit. */
const NEAR_LIMIT_REMAINING = 20;

/** The furthest over the limit the count shows exactly; beyond it, it shows "−99+" so it fits inside the ring. */
const MAX_SHOWN_OVER = 99;

/** A true minus sign: as wide as a digit and centred on it, unlike a hyphen. */
const MINUS = "\u2212";

export type CharacterRingTone = "empty" | "normal" | "near" | "over";

export type CharacterRingState = {
  tone: CharacterRingTone;
  /** How much of the ring is filled, from 0 to 1; full once the limit is reached. */
  filled: number;
  /** Characters left (with a minus sign once over, and "−99+" beyond −99), shown only when near or over the limit. */
  countLabel: string | null;
  /** What screen readers announce, only when near or over the limit. */
  spokenLabel: string | null;
};

/** How many characters of this text count toward a limit: like the server, leading and trailing whitespace doesn't. */
function countedLength(text: string): number {
  return text.trim().length;
}

/** Whether this text is too long to submit against this limit. */
export function isOverLimit(text: string, max: number): boolean {
  return countedLength(text) > max;
}

/** How a character limit ring looks for this text against this limit. */
export function characterRing(text: string, max: number): CharacterRingState {
  const length = countedLength(text);
  const remaining = max - length;
  const tone: CharacterRingTone =
    length === 0 ? "empty" : remaining < 0 ? "over" : remaining <= NEAR_LIMIT_REMAINING ? "near" : "normal";
  const shown = tone === "near" || tone === "over";
  return {
    tone,
    filled: Math.min(length / max, 1),
    countLabel: shown ? countLabel(remaining) : null,
    spokenLabel: shown ? spokenLabel(remaining) : null,
  };
}

function countLabel(remaining: number): string {
  if (remaining >= 0) return String(remaining);
  return `${MINUS}${Math.min(-remaining, MAX_SHOWN_OVER)}${-remaining > MAX_SHOWN_OVER ? "+" : ""}`;
}

function spokenLabel(remaining: number): string {
  const count = Math.abs(remaining);
  const characters = `${count.toLocaleString("en-US")} ${count === 1 ? "character" : "characters"}`;
  return remaining < 0 ? `${characters} over the limit` : `${characters} left`;
}
