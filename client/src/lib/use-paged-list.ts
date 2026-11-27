import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { cursorToLoadMore, type PagedItems, pagedList, type PagedListState } from "./paged-list";
import { useRetry } from "./use-retry";

/** A server list being paged through, as `usePagedList` returns it. */
export type PagedList<T> = {
  state: PagedListState<T>;
  /** Load the next page; does nothing while one is already loading, so it's safe to call on every scroll. */
  loadMore: () => Promise<void>;
  /** After the first page failed: load it again. */
  retry: () => void;
  /** Change the loaded items in place, such as one whose Follow changed, keeping the next cursor. */
  changeItems: (change: (items: T[]) => T[]) => void;
  /** Remove a loaded item, such as a deleted Post: the very item the list rendered, keeping the next cursor. */
  removeItem: (item: T) => void;
  /**
   * Put a new item, such as a Post just written, at the top, unless `isListed` finds it already there.
   * While the first page is loading, that page may predate the item, so it loads the first page again instead;
   * after the first page failed, Retry will fetch it. Safe to call after an await: it acts on the list as it is now.
   */
  addItem: (item: T, isListed?: (listed: T) => boolean) => void;
};

/**
 * Pages through a server list: loads the first page whenever `fetchPage` changes (wrap it in useCallback
 * keyed on what it fetches), then `loadMore` appends the next. A response that arrives after the list
 * has moved on, to a new `fetchPage`, a retry, or leaving the page, is ignored.
 * While `enabled` is false (say, a Feed whose tab hasn't been opened) it fetches nothing and stays loading.
 * With `keepWhileRefreshing` (a search), a new `fetchPage` keeps the loaded items on screen, marked `refreshing`, until
 * its first page replaces them; without it (a Feed, whose Posts mustn't show under another Feed's tab) it shows loading.
 */
export function usePagedList<T>(
  fetchPage: (cursor?: string) => Promise<PagedItems<T>>,
  { enabled = true, keepWhileRefreshing = false }: { enabled?: boolean; keepWhileRefreshing?: boolean } = {},
): PagedList<T> {
  const newListRequested = keepWhileRefreshing ? "refreshRequested" : "firstPageRequested";
  const [state, dispatch] = useReducer(pagedList<T>, { status: "loading" });
  const reset = useCallback(() => dispatch({ type: "firstPageRequested" }), []);
  const { attempt, retry } = useRetry(reset);
  // Bumped whenever the list moves on; a response for an older generation is stale.
  const generation = useRef(0);
  // The page Load more last asked for, kept until it fails. State says it's loading only from the next render on,
  // and the next render's cursor only after that, so two calls before it (say, two scroll events) would both
  // fetch the same page without this.
  const requested = useRef<{ generation: number; cursor: string } | null>(null);
  // The list as last rendered, for callers that act after an await.
  const latest = useRef(state);
  useLayoutEffect(() => {
    latest.current = state;
  });

  // A new `fetchPage` is a different list: show it loading (or refreshing) from this render on, not the old list's
  // items as they were until the effect below catches up (say, one Feed's Posts under the other Feed's tab).
  const [listFor, setListFor] = useState(() => fetchPage);
  if (listFor !== fetchPage) {
    setListFor(() => fetchPage);
    dispatch({ type: newListRequested });
  }

  useEffect(() => {
    if (!enabled) return;
    const current = ++generation.current;
    dispatch({ type: newListRequested });
    fetchPage()
      .then((page) => {
        if (current === generation.current) dispatch({ type: "firstPageLoaded", page });
      })
      .catch((error: unknown) => {
        console.error(error);
        if (current === generation.current) dispatch({ type: "firstPageFailed", error });
      });
    return () => {
      generation.current++;
    };
  }, [fetchPage, attempt, enabled, newListRequested]);

  const cursor = cursorToLoadMore(state);
  const loadMore = useCallback(async () => {
    const current = generation.current;
    if (cursor === null) return;
    if (requested.current?.generation === current && requested.current.cursor === cursor) return;
    const request = { generation: current, cursor };
    requested.current = request;
    dispatch({ type: "loadMoreStarted" });
    try {
      const page = await fetchPage(cursor);
      if (current === generation.current) dispatch({ type: "moreLoaded", page });
    } catch (error) {
      console.error(error);
      // Let Load more ask for this page again.
      if (requested.current === request) requested.current = null;
      if (current === generation.current) dispatch({ type: "loadMoreFailed" });
    }
  }, [fetchPage, cursor]);

  const changeItems = useCallback((change: (items: T[]) => T[]) => dispatch({ type: "itemsChanged", change }), []);

  const removeItem = useCallback((item: T) => dispatch({ type: "itemRemoved", item }), []);

  const addItem = useCallback(
    (item: T, isListed?: (listed: T) => boolean) => {
      const { status } = latest.current;
      if (status === "loaded") dispatch({ type: "itemAdded", item, isListed });
      else if (status === "loading") retry();
    },
    [retry],
  );

  return { state, loadMore, retry, changeItems, removeItem, addItem };
}
