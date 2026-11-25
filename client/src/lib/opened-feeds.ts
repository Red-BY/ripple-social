import { FEEDS, type Feed } from "./posts";

/**
 * The Feeds open on the home page, which it renders: those opened so far while the reader stays on it, plus the
 * one on screen, in tab order. Hands back `opened` itself when the Feed on screen is already open, so the page can tell nothing changed.
 */
export function openedFeeds(opened: readonly Feed[], current: Feed): readonly Feed[] {
  if (opened.includes(current)) return opened;
  return FEEDS.filter((feed) => feed === current || opened.includes(feed));
}
