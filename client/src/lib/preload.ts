/**
 * Preloading on intent (ADR-0004): a Profile or Post someone looks likely to open starts loading into the remembered
 * store, so a first visit usually arrives with its content already there.
 */
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";
import { commentsQuery, listedPost, postQuery, profilePostsQuery, profileQuery } from "./remembered";

/** How long after a preload finishes opening its page still uses it rather than refreshing it. */
export const PRELOAD_FRESH = 30_000;

/**
 * The queries a preload started that no page has opened since. A session change clears the store, and with it these.
 */
const unopened = new WeakSet<Query>();

/** Start loading a Profile's header and the first page of its Posts, which its page shows together. */
export function preloadProfile(client: QueryClient, username: string): void {
  preload(client, profileQuery(username).queryKey, () => client.prefetchQuery(profileQuery(username)));
  preload(client, profilePostsQuery(username).queryKey, () => client.prefetchInfiniteQuery(profilePostsQuery(username)));
}

/**
 * Start loading a Post's Comments, and the Post itself when no card lists it; a Post a card lists shows from the
 * card's copy, and refreshes on arrival.
 */
export function preloadPost(client: QueryClient, postId: string): void {
  preload(client, commentsQuery(postId).queryKey, () => client.prefetchQuery(commentsQuery(postId)));
  if (listedPost(client, postId) === undefined) {
    preload(client, postQuery(client, postId).queryKey, () => client.prefetchQuery(postQuery(client, postId)));
  }
}

/**
 * Start the query at `queryKey` loading with `prefetch`, and mark it preloaded, unless it's remembered (a return
 * refreshes it anyway) or already loading. Prefetching never rejects: a failed preload leaves the query with nothing
 * loaded (and is only logged), so opening its page runs the normal first load.
 */
function preload(client: QueryClient, queryKey: QueryKey, prefetch: () => Promise<void>): void {
  const state = client.getQueryState(queryKey);
  if (state !== undefined && (state.data !== undefined || state.fetchStatus === "fetching")) return;
  void prefetch();
  const query = findQuery(client, queryKey);
  if (query) unopened.add(query);
}

function findQuery(client: QueryClient, queryKey: QueryKey): Query | undefined {
  return client.getQueryCache().find({ queryKey, exact: true });
}

/**
 * How long the page opening the query at `queryKey` treats it as fresh. A preload is the arrival's own load: one still
 * running, or finished less than PRELOAD_FRESH ago, isn't refreshed again. Anything else (an older preload, or a
 * return to a page already opened) refreshes on arrival, as remembered content does. Read it as the page opens, then
 * call `preloadOpened`.
 */
export function arrivalStaleTime(client: QueryClient, queryKey: QueryKey): number {
  const query = findQuery(client, queryKey);
  if (!query || !unopened.has(query)) return 0;
  const { fetchStatus, data, dataUpdatedAt } = query.state;
  const fresh = fetchStatus === "fetching" || (data !== undefined && Date.now() - dataUpdatedAt < PRELOAD_FRESH);
  return fresh ? Infinity : 0;
}

/** The page has opened the query at `queryKey`: from now on, coming back to it is a return, which refreshes it. */
export function preloadOpened(client: QueryClient, queryKey: QueryKey): void {
  const query = findQuery(client, queryKey);
  if (query) unopened.delete(query);
}
