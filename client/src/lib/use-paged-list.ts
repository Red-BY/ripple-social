import { useCallback, useEffect, useReducer, useRef, useState } from "react";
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
};

/**
 * Pages through a server list: loads the first page whenever `fetchPage` changes (wrap it in useCallback
 * keyed on what it fetches), then `loadMore` appends the next. A response that arrives after the list
 * has moved on, to a new `fetchPage`, a retry, or leaving the page, is ignored.
 * With `keepWhileRefreshing` (a search), a new `fetchPage` keeps the loaded items on screen, marked `refreshing`, until
 * its first page replaces them; without it (a User's Posts, which mustn't show under another User's Profile) it shows loading.
 */
export function usePagedList<T>(
  fetchPage: (cursor?: string) => Promise<PagedItems<T>>,
  { keepWhileRefreshing = false }: { keepWhileRefreshing?: boolean } = {},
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

  // A new `fetchPage` is a different list: show it loading (or refreshing) from this render on, not the old list's
  // items as they were until the effect below catches up (say, one User's Posts under another User's Profile).
  const [listFor, setListFor] = useState(() => fetchPage);
  if (listFor !== fetchPage) {
    setListFor(() => fetchPage);
    dispatch({ type: newListRequested });
  }

  useEffect(() => {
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
  }, [fetchPage, attempt, newListRequested]);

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

  return { state, loadMore, retry, changeItems, removeItem };
}
