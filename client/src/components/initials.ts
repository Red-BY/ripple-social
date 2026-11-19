/**
 * Up to two letters for an initials avatar: the first letter of the first and last words
 * of a display name. Underscores separate words, as they do in Usernames.
 */
export function initials(displayName: string): string {
  const words = displayName.split(/[\s_]+/).filter((word) => word !== "");
  const first = words[0];
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  return [first, last]
    .filter((word) => word !== undefined)
    .map((word) => Array.from(word)[0]!.toUpperCase())
    .join("");
}
