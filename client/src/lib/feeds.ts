import { type InfiniteData, infiniteQueryOptions, type QueryClient } from "@tanstack/react-query";
import type { LikeState } from "./likes";
import { FEEDS, type Feed, fetchFeed, type PagedPosts, type Post } from "./posts";

/** A Feed's loaded pages, as remembered. */
type FeedData = InfiniteData<PagedPosts, string | undefined>;

/** Where a Feed's Posts are remembered. */
export function feedQueryKey(feed: Feed) {
  return ["feed", feed] as const;
}

/** A Feed's Posts, page by page, remembered for the session (ADR-0004). */
export function feedQuery(feed: Feed) {
  return infiniteQueryOptions({
    queryKey: feedQueryKey(feed),
    queryFn: ({ pageParam }) => fetchFeed(feed, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}

/**
 * Change the Posts remembered for `feed`, if it has been loaded, after the signed-in User changed them on the server.
 * A load already under way may have started before that change and would undo it when it lands, so it's cancelled
 * (keeping the changed Posts) and started again.
 */
function changeFeed(client: QueryClient, feed: Feed, change: (pages: PagedPosts[]) => PagedPosts[]) {
  const queryKey = feedQueryKey(feed);
  client.setQueryData<FeedData>(queryKey, (data) => data && { ...data, pages: change(data.pages) });
  if (client.getQueryState(queryKey)?.fetchStatus !== "fetching") return;
  // Cancelling is synchronous: it puts back the Posts as changed above, or a first load's pending state.
  void client.cancelQueries({ queryKey });
  void client.refetchQueries({ queryKey });
}

/** The signed-in User wrote `post`: it heads their Following Feed (their own Posts never show in Discover). */
export function postWritten(client: QueryClient, post: Post): void {
  changeFeed(client, "following", (pages) => {
    if (pages.some((page) => page.posts.some((listed) => listed.id === post.id))) return pages;
    const [first, ...rest] = pages;
    return first ? [{ ...first, posts: [post, ...first.posts] }, ...rest] : pages;
  });
}

/** Change the Posts in every remembered Feed, page by page. */
function changeEveryFeed(client: QueryClient, change: (posts: Post[]) => Post[]) {
  for (const feed of FEEDS) changeFeed(client, feed, (pages) => pages.map((page) => ({ ...page, posts: change(page.posts) })));
}

/** The signed-in User deleted the Post with `postId`: it leaves every remembered Feed. */
export function postDeleted(client: QueryClient, postId: string): void {
  changeEveryFeed(client, (posts) => posts.filter((listed) => listed.id !== postId));
}

/** The signed-in User Liked or unLiked the Post with `postId`, which now has `likes`: every remembered copy shows them. */
export function postLikeChanged(client: QueryClient, postId: string, likes: LikeState): void {
  changeEveryFeed(client, (posts) => posts.map((listed) => (listed.id === postId ? { ...listed, ...likes } : listed)));
}
