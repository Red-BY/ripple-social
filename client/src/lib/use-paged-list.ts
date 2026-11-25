import { useCallback, useEffect, useReducer, useRef } from "react";
import { type PagedItems, pagedList, type PagedListState } from "./paged-list";
import { useRetry } from "./use-retry";

/**
 * Pages through a server list: loads the first page whenever `fetchPage` changes (wrap it in useCallback
 * keyed on what it fetches), then `loadMore` appends the next. A response that arrives after the list
 * has moved on, to a new `fetchPage`, a retry, or leaving the page, is ignored.
 */
export function usePagedList<T>(fetchPage: (cursor?: string) => Promise<PagedItems<T>>): {
  state: PagedListState<T>;
  loadMore: () => Promise<void>;
  /** After the first page failed: load it again. */
  retry: () => void;
  /** Change the loaded items in place, such as one whose Follow changed, keeping the next cursor. */
  changeItems: (change: (items: T[]) => T[]) => void;
  /** Remove a loaded item, such as a deleted Post: the very item the list rendered, keeping the next cursor. */
  removeItem: (item: T) => void;
} {
  const [state, dispatch] = useReducer(pagedList<T>, { status: "loading" });
  const reset = useCallback(() => dispatch({ type: "firstPageRequested" }), []);
  const { attempt, retry } = useRetry(reset);
  // Bumped whenever the list moves on; a response for an older generation is stale.
  const generation = useRef(0);

  useEffect(() => {
    const current = ++generation.current;
    dispatch({ type: "firstPageRequested" });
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
  }, [fetchPage, attempt]);

  async function loadMore() {
    if (state.status !== "loaded" || !state.nextCursor || state.loadingMore) return;
    const current = generation.current;
    dispatch({ type: "loadMoreStarted" });
    try {
      const page = await fetchPage(state.nextCursor);
      if (current === generation.current) dispatch({ type: "moreLoaded", page });
    } catch (error) {
      console.error(error);
      if (current === generation.current) dispatch({ type: "loadMoreFailed" });
    }
  }

  const changeItems = useCallback((change: (items: T[]) => T[]) => dispatch({ type: "itemsChanged", change }), []);

  const removeItem = useCallback((item: T) => dispatch({ type: "itemRemoved", item }), []);

  return { state, loadMore, retry, changeItems, removeItem };
}
