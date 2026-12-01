import { useState } from "react";
import { type LoadStatus, type PageRevealStatus, pageRevealStatus } from "./page-reveal";
import { useLoadingDisplay } from "./use-loading-display";

/** What a page whose main load and part are revealed together shows at this render. */
export type PageReveal = {
  /** Where the page stands, from `pageRevealStatus`. */
  status: PageRevealStatus;
  /** Show the page's content (or its main error) now; otherwise its skeleton. */
  revealing: boolean;
  /** Whether that skeleton is due yet; before then it's held invisible, keeping the content's room. */
  skeletonVisible: boolean;
};

/**
 * Reveals a page's main load and its part together (`pageRevealStatus`), timed like any loading view
 * (`useLoadingDisplay`): nothing at first, then the skeleton when slow. Once revealed, the main content stays while
 * only the part loads again; a new main load (Try again on its error, or moving to another one) starts over.
 *
 * With `revealMainAtOnce`, main content there from the first frame is revealed then, without waiting for the part,
 * which shows its own loading under it.
 */
export function usePageReveal(main: LoadStatus, part: LoadStatus, { revealMainAtOnce = false } = {}): PageReveal {
  const [revealed, setRevealed] = useState(() => revealMainAtOnce && main === "loaded");
  if (revealed && main === "loading") setRevealed(false);
  const status = pageRevealStatus({ main, part, revealed });
  if (!revealed && status === "ready") setRevealed(true);

  const display = useLoadingDisplay(status === "loading");
  return {
    status,
    // While loading, only the render React discards when the load starts is "content"; it shows the skeleton too.
    revealing: display === "content" && status !== "loading",
    skeletonVisible: display !== "nothing",
  };
}
