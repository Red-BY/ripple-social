import { describe, expect, it } from "vitest";
import { pagedList, type PagedListState } from "./paged-list";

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

  it("lets the page change its loaded items, such as removing one, without losing its place", () => {
    const firstPage = pagedList(loading, { type: "firstPageLoaded", page: { items: ["ada", "bo"], nextCursor: "bo" } });
    const state = pagedList(firstPage, { type: "itemsChanged", change: (items) => items.filter((item) => item !== "ada") });
    expect(state).toEqual({ status: "loaded", items: ["bo"], nextCursor: "bo", loadingMore: false, moreFailed: false });
  });
});
