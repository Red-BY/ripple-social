import { describe, expect, it } from "vitest";
import { cursorToLoadMore, pagedList, type PagedListState, retriesOnReturn } from "./paged-list";

const loading: PagedListState<string> = { status: "loading" };

describe("pagedList", () => {
  it("shows the first page, with Load more when there's a page after it", () => {
    const state = pagedList(loading, { type: "firstPageLoaded", page: { items: ["ada", "bo"], nextCursor: "bo" } });
    expect(state).toEqual({ status: "loaded", items: ["ada", "bo"], nextCursor: "bo", loadingMore: false, moreFailed: false });
  });

  it("appends the next page after Load more", () => {
    const firstPage = pagedList(loading, { type: "firstPageLoaded", page: { items: ["ada", "bo"], nextCursor: "bo" } });
    const loadingMore = pagedList(firstPage, { type: "loadMoreStarted" });
    expect(loadingMore).toMatchObject({ items: ["ada", "bo"], loadingMore: true });

    const state = pagedList(loadingMore, { type: "moreLoaded", page: { items: ["cy", "di"], nextCursor: "di" } });
    expect(state).toEqual({
      status: "loaded",
      items: ["ada", "bo", "cy", "di"],
      nextCursor: "di",
      loadingMore: false,
      moreFailed: false,
    });
  });

  it("stops offering Load more once the last page has loaded", () => {
    const firstPage = pagedList(loading, { type: "firstPageLoaded", page: { items: ["ada", "bo"], nextCursor: "bo" } });
    const loadingMore = pagedList(firstPage, { type: "loadMoreStarted" });
    const state = pagedList(loadingMore, { type: "moreLoaded", page: { items: ["cy"], nextCursor: null } });
    expect(state).toMatchObject({ items: ["ada", "bo", "cy"], nextCursor: null, loadingMore: false });
  });

  it("keeps the loaded items when Load more fails, and clears the failure on retry", () => {
    const firstPage = pagedList(loading, { type: "firstPageLoaded", page: { items: ["ada", "bo"], nextCursor: "bo" } });
    const failed = pagedList(pagedList(firstPage, { type: "loadMoreStarted" }), { type: "loadMoreFailed" });
    expect(failed).toEqual({ status: "loaded", items: ["ada", "bo"], nextCursor: "bo", loadingMore: false, moreFailed: true });

    const retrying = pagedList(failed, { type: "loadMoreStarted" });
    expect(retrying).toMatchObject({ loadingMore: true, moreFailed: false });

    const state = pagedList(retrying, { type: "moreLoaded", page: { items: ["cy"], nextCursor: null } });
    expect(state).toEqual({ status: "loaded", items: ["ada", "bo", "cy"], nextCursor: null, loadingMore: false, moreFailed: false });
  });

  it("holds the error when the first page fails, and loads again from scratch on retry", () => {
    const error = new Error("offline");
    const failed = pagedList(loading, { type: "firstPageFailed", error });
    expect(failed).toEqual({ status: "error", error });

    const retrying = pagedList(failed, { type: "firstPageRequested" });
    expect(retrying).toEqual({ status: "loading" });

    const state = pagedList(retrying, { type: "firstPageLoaded", page: { items: ["ada"], nextCursor: null } });
    expect(state).toEqual({ status: "loaded", items: ["ada"], nextCursor: null, loadingMore: false, moreFailed: false });
  });

  it("removes a loaded item, such as a deleted Post, keeping its place in the list", () => {
    const ada = { name: "ada" };
    const bo = { name: "bo" };
    const cy = { name: "cy" };
    const firstPage = pagedList<{ name: string }>(
      { status: "loading" },
      { type: "firstPageLoaded", page: { items: [ada, bo, cy], nextCursor: "cy" } },
    );
    const state = pagedList(firstPage, { type: "itemRemoved", item: bo });
    expect(state).toEqual({ status: "loaded", items: [ada, cy], nextCursor: "cy", loadingMore: false, moreFailed: false });
  });

  it("removes only the item it's given, even when another looks the same", () => {
    const first = { name: "ada" };
    const lookalike = { name: "ada" };
    const firstPage = pagedList<{ name: string }>(
      { status: "loading" },
      { type: "firstPageLoaded", page: { items: [first, lookalike], nextCursor: null } },
    );
    const state = pagedList(firstPage, { type: "itemRemoved", item: lookalike });
    expect(state.status === "loaded" && state.items).toStrictEqual([first]);
    expect(state.status === "loaded" && state.items[0]).toBe(first);
  });

  it("lets the page change its loaded items, such as updating one, without losing its place", () => {
    const firstPage = pagedList(loading, { type: "firstPageLoaded", page: { items: ["ada", "bo"], nextCursor: "bo" } });
    const state = pagedList(firstPage, { type: "itemsChanged", change: (items) => items.map((item) => (item === "ada" ? "ada!" : item)) });
    expect(state).toEqual({ status: "loaded", items: ["ada!", "bo"], nextCursor: "bo", loadingMore: false, moreFailed: false });
  });

  it("adds an item, such as a Post just written, to the top of the loaded list, keeping the next cursor", () => {
    const firstPage = pagedList(loading, { type: "firstPageLoaded", page: { items: ["bo", "cy"], nextCursor: "cy" } });
    const state = pagedList(firstPage, { type: "itemAdded", item: "ada" });
    expect(state).toEqual({ status: "loaded", items: ["ada", "bo", "cy"], nextCursor: "cy", loadingMore: false, moreFailed: false });
  });

  it("doesn't add an item that's already listed, such as a Post the first page fetched after it was written", () => {
    const firstPage = pagedList<{ id: string }>(
      { status: "loading" },
      { type: "firstPageLoaded", page: { items: [{ id: "ada" }, { id: "bo" }], nextCursor: null } },
    );
    const state = pagedList(firstPage, { type: "itemAdded", item: { id: "ada" }, isListed: (listed) => listed.id === "ada" });
    expect(state).toBe(firstPage);
  });
});

describe("cursorToLoadMore", () => {
  it("offers the next page's cursor once a page with more after it has loaded", () => {
    const firstPage = pagedList(loading, { type: "firstPageLoaded", page: { items: ["ada", "bo"], nextCursor: "bo" } });
    expect(cursorToLoadMore(firstPage)).toBe("bo");
  });

  it("refuses to load more while a load is in flight, so the same page is never requested twice", () => {
    const firstPage = pagedList(loading, { type: "firstPageLoaded", page: { items: ["ada", "bo"], nextCursor: "bo" } });
    const loadingMore = pagedList(firstPage, { type: "loadMoreStarted" });
    expect(cursorToLoadMore(loadingMore)).toBeNull();
  });

  it("refuses to load more before the first page or after the last", () => {
    expect(cursorToLoadMore(loading)).toBeNull();
    const lastPage = pagedList(loading, { type: "firstPageLoaded", page: { items: ["ada"], nextCursor: null } });
    expect(cursorToLoadMore(lastPage)).toBeNull();
  });
});

describe("retriesOnReturn", () => {
  const loading: PagedListState<string> = { status: "loading" };

  it("retries a list whose first page failed, so returning to it doesn't show the stale error", () => {
    expect(retriesOnReturn(pagedList(loading, { type: "firstPageFailed", error: new Error("offline") }))).toBe(true);
  });

  it("leaves a loaded list as it was, even when its Load more failed, so it waits for the Load more button", () => {
    const loaded = pagedList(loading, { type: "firstPageLoaded", page: { items: ["ada"], nextCursor: "bo" } });
    expect(retriesOnReturn(loaded)).toBe(false);
    const moreFailed = pagedList(pagedList(loaded, { type: "loadMoreStarted" }), { type: "loadMoreFailed" });
    expect(retriesOnReturn(moreFailed)).toBe(false);
  });

  it("leaves a list whose first page is still loading to finish", () => {
    expect(retriesOnReturn(loading)).toBe(false);
  });
});
