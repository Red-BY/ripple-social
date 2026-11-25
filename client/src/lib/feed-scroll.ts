type FeedScroll = {
  /** The window scroll the reader left the Feed at, or undefined if it's opened for the first time. */
  remembered: number | undefined;
  /** The window scroll when switching to the Feed. */
  current: number;
  /** The window scroll at which the sticky Feed tabs pin: any Feed scrolled to its top. */
  pinned: number;
};

/**
 * Where to scroll the window when the home page switches to a Feed. A Feed left below its pinned tabs is returned to
 * where it was left. Otherwise it's at its top (opened for the first time, or left above the tabs, whose content both
 * Feeds share): the tabs are pinned, unless the reader is above that point, where they stay.
 */
export function feedScrollTarget({ remembered, current, pinned }: FeedScroll): number {
  if (remembered !== undefined && remembered > pinned) return remembered;
  return Math.min(current, pinned);
}
