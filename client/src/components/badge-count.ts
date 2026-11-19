/** The label for a navigation badge counting pending items, or null when there are none. */
export function formatBadgeCount(count: number): string | null {
  if (count <= 0) return null;
  return count > 99 ? "99+" : String(count);
}
