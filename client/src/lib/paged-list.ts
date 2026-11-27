/** One page of a server list; nextCursor fetches the page after it and is null on the last page. */
export type PagedItems<T> = { items: T[]; nextCursor: string | null };

/** Where paging through a server list stands. */
export type PagedListState<T> =
  | { status: "loading" }
  | { status: "error"; error: unknown }
  | {
      status: "loaded";
      items: T[];
      nextCursor: string | null;
      loadingMore: boolean;
      moreFailed: boolean;
      /** A new list (a new search) is loading; these are the previous list's items, kept on screen until it arrives. */
      refreshing: boolean;
    };

/** Something that happened while paging. */
export type PagedListEvent<T> =
  | { type: "firstPageRequested" }
  /** A new list's first page is loading, keeping the loaded items on screen until it arrives. */
  | { type: "refreshRequested" }
  | { type: "firstPageFailed"; error: unknown }
  | { type: "firstPageLoaded"; page: PagedItems<T> }
  | { type: "loadMoreStarted" }
  | { type: "moreLoaded"; page: PagedItems<T> }
  | { type: "loadMoreFailed" }
  | { type: "itemsChanged"; change: (items: T[]) => T[] }
  | { type: "itemRemoved"; item: T }
  /** isListed: whether a loaded item is the one being added, so it isn't listed twice. */
  | { type: "itemAdded"; item: T; isListed?: (listed: T) => boolean };

/** The paged list after an event. */
export function pagedList<T>(state: PagedListState<T>, event: PagedListEvent<T>): PagedListState<T> {
  switch (event.type) {
    case "firstPageRequested":
      return { status: "loading" };
    case "refreshRequested":
      return state.status === "loaded"
        ? { ...state, loadingMore: false, moreFailed: false, refreshing: true }
        : { status: "loading" };
    case "firstPageFailed":
      return { status: "error", error: event.error };
    case "firstPageLoaded":
      return { status: "loaded", items: event.page.items, nextCursor: event.page.nextCursor, loadingMore: false, moreFailed: false, refreshing: false };
    case "loadMoreStarted":
      return state.status === "loaded" ? { ...state, loadingMore: true, moreFailed: false } : state;
    case "moreLoaded":
      return state.status === "loaded"
        ? { ...state, items: [...state.items, ...event.page.items], nextCursor: event.page.nextCursor, loadingMore: false }
        : state;
    case "loadMoreFailed":
      return state.status === "loaded" ? { ...state, loadingMore: false, moreFailed: true } : state;
    case "itemsChanged":
      return state.status === "loaded" ? { ...state, items: event.change(state.items) } : state;
    case "itemRemoved":
      return state.status === "loaded" ? { ...state, items: state.items.filter((item) => item !== event.item) } : state;
    case "itemAdded":
      if (state.status !== "loaded" || (event.isListed && state.items.some(event.isListed))) return state;
      return { ...state, items: [event.item, ...state.items] };
  }
}

/**
 * The cursor of the page Load more should fetch next, or null when it shouldn't fetch: none loaded yet, none left, one
 * already loading, or a new list loading in place of these items.
 */
export function cursorToLoadMore<T>(state: PagedListState<T>): string | null {
  return state.status === "loaded" && !state.loadingMore && !state.refreshing ? state.nextCursor : null;
}

/**
 * Whether coming back to a list kept off screen (a Feed whose tab was inactive) fetches its first page again: only
 * when that page failed, since it has nothing to show. A loaded list is shown as it was, even one whose Load more
 * failed, which still waits for its "Load more" button.
 */
export function retriesOnReturn<T>(state: PagedListState<T>): boolean {
  return state.status === "error";
}
