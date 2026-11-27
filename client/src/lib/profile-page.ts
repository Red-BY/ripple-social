/**
 * What a Profile page shows while its Profile and the first page of its Posts load in parallel: it reveals the header
 * and the Posts together, in one go, rather than one after the other.
 */

/** Where a load stands. */
export type LoadStatus = "loading" | "loaded" | "error";

/** "loading": nothing to reveal yet. "profileError": the whole page shows the Profile's error. "ready": reveal both. */
export type ProfilePageStatus = "loading" | "profileError" | "ready";

type ProfilePageLoads = {
  /** The Profile's load. */
  profile: LoadStatus;
  /** The load of the first page of its Posts. */
  posts: LoadStatus;
  /** Whether this Profile's page has been revealed since its Profile last started loading. */
  revealed: boolean;
};

/**
 * What the page shows given its Profile's load and its Posts' first page: a failed Profile is the whole page's error at
 * once (the Posts are moot); otherwise it waits for both, and a failure of the Posts alone is revealed with the header.
 * Once revealed, the header stays while only the Posts load again (Try again on their error shows its own skeleton).
 */
export function profilePageStatus({ profile, posts, revealed }: ProfilePageLoads): ProfilePageStatus {
  if (profile === "error") return "profileError";
  if (profile === "loading" || (posts === "loading" && !revealed)) return "loading";
  return "ready";
}
