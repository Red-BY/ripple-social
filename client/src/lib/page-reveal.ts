/**
 * What a page shows while its main load (a Profile, a Post) and a part of it that loads alongside (the first page of
 * the Profile's Posts, the Post's Comments) are fetched in parallel: it reveals both together, in one go, rather than
 * one after the other.
 */

/** Where a load stands. */
export type LoadStatus = "loading" | "loaded" | "error";

/** "loading": nothing to reveal yet. "mainError": the whole page shows the main load's error. "ready": reveal both. */
export type PageRevealStatus = "loading" | "mainError" | "ready";

type PageLoads = {
  /** The load the page is about. */
  main: LoadStatus;
  /** The load of the part revealed with it. */
  part: LoadStatus;
  /** Whether the page has been revealed since its main load last started. */
  revealed: boolean;
};

/**
 * What the page shows given its main load and its part: a failed main load is the whole page's error at once (the part
 * is moot); otherwise it waits for both, and a failure of the part alone is revealed with the main content. Once
 * revealed, the main content stays while only the part loads again (Try again on its error shows its own skeleton).
 */
export function pageRevealStatus({ main, part, revealed }: PageLoads): PageRevealStatus {
  if (main === "error") return "mainError";
  if (main === "loading" || (part === "loading" && !revealed)) return "loading";
  return "ready";
}

/**
 * Where a remembered load (ADR-0004) stands: anything remembered is loaded from the first frame, even while it
 * refreshes or after a refresh failed, which keeps it on screen with no error; only with nothing remembered is it
 * loading or failed.
 */
export function rememberedLoadStatus({ data, status }: { data: unknown; status: "pending" | "error" | "success" }): LoadStatus {
  if (data !== undefined) return "loaded";
  return status === "error" ? "error" : "loading";
}
