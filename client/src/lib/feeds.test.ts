import { type InfiniteData, InfiniteQueryObserver, type QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { feedQuery, feedQueryKey, postDeleted, postLikeChanged, postWritten } from "./feeds";
import type { Feed, PagedPosts, Post } from "./posts";
import { createQueryClient } from "./query-client";

function post(id: string, overrides: Partial<Post> = {}): Post {
  return {
    id,
    text: `Post ${id}`,
    image: null,
    imageRemovedAt: null,
    createdAt: "2026-12-01T12:00:00.000Z",
    author: { username: "ada", displayName: "Ada", avatarUrl: null },
    commentCount: 0,
    latestComments: [],
    likeCount: 0,
    likedByMe: false,
    ...overrides,
  };
}

function remember(client: QueryClient, feed: Feed, pages: Post[][]) {
  client.setQueryData<InfiniteData<PagedPosts, string | undefined>>(feedQueryKey(feed), {
    pages: pages.map((posts, index) => ({ posts, nextCursor: index < pages.length - 1 ? `c${index + 1}` : null })),
    pageParams: pages.map((_, index) => (index === 0 ? undefined : `c${index}`)),
  });
}

function remembered(client: QueryClient, feed: Feed): string[][] | undefined {
  return client
    .getQueryData<InfiniteData<PagedPosts>>(feedQueryKey(feed))
    ?.pages.map((page) => page.posts.map((listed) => listed.id));
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

/** The Following Feed's query, loading its pages from `fetchPage` instead of the server. */
function followingQueryWith(fetchPage: () => Promise<PagedPosts>) {
  return { ...feedQuery("following"), queryFn: fetchPage };
}

let client: QueryClient;
beforeEach(() => {
  client = createQueryClient();
});

describe("postWritten", () => {
  it("puts the new Post at the top of the remembered Following Feed, and nowhere else", () => {
    remember(client, "following", [[post("b"), post("a")]]);
    remember(client, "discover", [[post("x")]]);
    postWritten(client, post("c"));
    expect(remembered(client, "following")).toEqual([["c", "b", "a"]]);
    expect(remembered(client, "discover")).toEqual([["x"]]);
  });

  it("doesn't list a Post twice", () => {
    remember(client, "following", [[post("c"), post("b")]]);
    postWritten(client, post("c"));
    expect(remembered(client, "following")).toEqual([["c", "b"]]);
  });

  it("loads the Following Feed again when a load already under way may predate the Post", async () => {
    remember(client, "following", [[post("b")]]);
    // The server as it was when the refresh started, then as it is after the Post was written.
    const responses = [deferred<PagedPosts>(), deferred<PagedPosts>()];
    let call = 0;
    const refresh = client.fetchInfiniteQuery(followingQueryWith(() => responses[call++]!.promise));
    postWritten(client, post("c"));
    expect(remembered(client, "following")).toEqual([["c", "b"]]);
    responses[0]!.resolve({ posts: [post("b")], nextCursor: null });
    responses[1]!.resolve({ posts: [post("c"), post("b")], nextCursor: null });
    await refresh.catch(() => {});
    await vi.waitFor(() => expect(client.getQueryState(feedQueryKey("following"))?.fetchStatus).toBe("idle"));
    expect(remembered(client, "following")).toEqual([["c", "b"]]);
  });

  it("starts the on-screen Following Feed's first load again when it may predate the Post", async () => {
    const responses = [deferred<PagedPosts>(), deferred<PagedPosts>()];
    let call = 0;
    // The Following Feed on screen, loading its first page.
    const onScreen = new InfiniteQueryObserver(client, followingQueryWith(() => responses[call++]!.promise));
    const unsubscribe = onScreen.subscribe(() => {});
    postWritten(client, post("c"));
    responses[0]!.resolve({ posts: [post("b")], nextCursor: null });
    responses[1]!.resolve({ posts: [post("c"), post("b")], nextCursor: null });
    await vi.waitFor(() => expect(client.getQueryState(feedQueryKey("following"))?.fetchStatus).toBe("idle"));
    expect(remembered(client, "following")).toEqual([["c", "b"]]);
    unsubscribe();
  });

  it("leaves a Following Feed that was never loaded to its first load, which will include the Post", () => {
    postWritten(client, post("c"));
    expect(remembered(client, "following")).toBeUndefined();
  });
});

describe("postDeleted", () => {
  it("takes the Post out of every remembered Feed and page, keeping the rest in order", () => {
    remember(client, "following", [[post("d"), post("c")], [post("b"), post("a")]]);
    remember(client, "discover", [[post("x"), post("b")]]);
    postDeleted(client, "b");
    expect(remembered(client, "following")).toEqual([["d", "c"], ["a"]]);
    expect(remembered(client, "discover")).toEqual([["x"]]);
  });
});

describe("postLikeChanged", () => {
  it("gives the Post its new Likes wherever it's remembered, leaving other Posts as they were", () => {
    remember(client, "following", [[post("b"), post("a", { likeCount: 4 })]]);
    remember(client, "discover", [[post("x")], [post("a", { likeCount: 4 })]]);
    postLikeChanged(client, "a", { likeCount: 5, likedByMe: true });
    const likesOf = (feed: Feed) =>
      client
        .getQueryData<InfiniteData<PagedPosts>>(feedQueryKey(feed))
        ?.pages.flatMap((page) => page.posts.map(({ id, likeCount, likedByMe }) => ({ id, likeCount, likedByMe })));
    expect(likesOf("following")).toEqual([
      { id: "b", likeCount: 0, likedByMe: false },
      { id: "a", likeCount: 5, likedByMe: true },
    ]);
    expect(likesOf("discover")).toEqual([
      { id: "x", likeCount: 0, likedByMe: false },
      { id: "a", likeCount: 5, likedByMe: true },
    ]);
  });
});
