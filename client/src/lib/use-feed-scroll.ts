import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { feedScrollTarget } from "./feed-scroll";
import type { Feed } from "./posts";

/** The window scroll at which the sticky tabs heading `column` pin: when the column's top reaches their sticky offset. */
function pinnedScrollY(column: HTMLElement, tabs: HTMLElement): number {
  return column.getBoundingClientRect().top + window.scrollY - parseFloat(getComputedStyle(tabs).top);
}

/**
 * Each Feed's own window scroll while the reader stays on the home page: on switching to `feed`, remembers where the
 * Feed left behind was scrolled and scrolls to where {@link feedScrollTarget} says. Attach `column` to the element the
 * sticky Feed `tabs` head.
 */
export function useFeedScroll(feed: Feed) {
  const column = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const remembered = useRef<Partial<Record<Feed, number>>>({});
  // The Feed whose scroll the window shows, which lags `feed` until the switch is applied.
  const scrolledFeed = useRef(feed);
  // The window scroll as of the last scroll event, not read on a switch: by then hiding the Feed left behind may have
  // shortened the page, and the browser clamped the scroll.
  const lastScrollY = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      lastScrollY.current = window.scrollY;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useLayoutEffect(() => {
    const leftFeed = scrolledFeed.current;
    if (leftFeed === feed || !column.current || !tabs.current) return;
    scrolledFeed.current = feed;
    remembered.current[leftFeed] = lastScrollY.current;
    const target = feedScrollTarget({
      remembered: remembered.current[feed],
      current: lastScrollY.current,
      pinned: pinnedScrollY(column.current, tabs.current),
    });
    window.scrollTo(0, target);
    lastScrollY.current = target;
  }, [feed]);

  /** Forget where `feed` was left, so switching to it next shows its top (e.g. to show a Post just added there). */
  function forget(feed: Feed) {
    delete remembered.current[feed];
  }

  return { column: column as RefObject<HTMLDivElement>, tabs: tabs as RefObject<HTMLDivElement>, forget };
}
