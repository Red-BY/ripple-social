import { Compass, Sparkles } from "lucide-react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { Link } from "react-router";
import { PostCard } from "@/components/PostCard";
import { EmptyState, ErrorState, PostListSkeleton, Spinner } from "@/components/states";
import { Button } from "@/components/ui/button";
import { feedQuery, feedQueryKey } from "@/lib/remembered";
import type { Feed } from "@/lib/posts";
import { useArrivalStaleTime } from "@/lib/use-arrival-stale-time";
import { useLoadingDisplay } from "@/lib/use-loading-display";

/** What an empty Feed says, and where it points instead. */
function EmptyFeed({ feed }: { feed: Feed }) {
  if (feed === "following") {
    return (
      <EmptyState
        icon={Compass}
        title="Your Following Feed is quiet"
        action={
          <>
            <Button asChild>
              <Link to="/">Browse Discover</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/users">Find people</Link>
            </Button>
          </>
        }
      >
        Posts from you and the Users you follow show up here. Find someone worth following in Discover.
      </EmptyState>
    );
  }
  return (
    <EmptyState icon={Sparkles} title="Nothing to discover yet">
      Posts by Users you don't follow will appear here.
    </EmptyState>
  );
}

/** One Feed, newest first, remembered for the session; the next page loads as the reader scrolls to the bottom. */
export function FeedPosts({ feed }: { feed: Feed }) {
  // Remembered Posts show at once and refresh quietly: on every return (each time this mounts), every loaded page is
  // fetched again and replaces them, and a refresh that fails keeps them, logged but with no error shown. A preload
  // from the nav bar is the arrival's own load (ADR-0004).
  const staleTime = useArrivalStaleTime(feedQueryKey(feed));
  const query = useInfiniteQuery({ ...feedQuery(feed), staleTime });
  const { data, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError, fetchNextPage, refetch } = query;
  const sentinel = useRef<HTMLDivElement>(null);

  // Not while the Feed is refreshing: fetching the next page would cancel the refresh, and a refresh may change
  // which page is next. Nor while one is already loading, so it's safe to call on every scroll.
  const canLoadMore = hasNextPage && !isFetching;
  const loadMore = useCallback(() => {
    if (canLoadMore) void fetchNextPage({ cancelRefetch: false });
  }, [canLoadMore, fetchNextPage]);

  // Infinite scroll: fetch the next page when the sentinel below the last Post comes into view.
  // After a failure it waits for the "Load more" button, so a broken connection doesn't retry in a loop.
  const canAutoLoad = canLoadMore && !isFetchNextPageError;
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !canAutoLoad) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: "400px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [canAutoLoad, loadMore]);

  // Only a Feed with nothing to show yet (its first load, or Try again) shows its skeleton, and only when it's slow;
  // remembered Posts are content from the first frame. Load more has its spinner.
  const display = useLoadingDisplay(query.status === "pending");
  if (display === "nothing") {
    // An invisible skeleton, not none at all: the page keeps the Feed's height, so the home page's scroll restore can
    // still pin the tabs when a Feed is first opened rather than being clamped to a page as short as the composer.
    return (
      <div className="invisible" aria-hidden>
        <PostListSkeleton />
      </div>
    );
  }
  // While loading, only the render React discards when the load starts is "content"; it shows the skeleton too.
  if (display === "skeleton" || data === undefined) {
    if (query.status !== "error") return <PostListSkeleton />;
    return (
      // Spaced like a Post below whatever heads the Feed (on the home page, the composer's line).
      <div className="pt-4">
        <ErrorState message="Couldn't load this Feed." onRetry={() => void refetch()} />
      </div>
    );
  }

  const posts = data.pages.flatMap((page) => page.posts);
  return (
    <div className="flex flex-col gap-4">
      {posts.length === 0 ? (
        <div className="pt-4">
          <EmptyFeed feed={feed} />
        </div>
      ) : (
        <div>
          {posts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}
      <div ref={sentinel} aria-hidden />
      {isFetchingNextPage && <Spinner label="Loading more Posts" className="self-center" />}
      {isFetchNextPageError && !isFetching && (
        <>
          <p role="alert" className="text-sm text-destructive">
            Couldn't load more Posts. Please try again.
          </p>
          <Button variant="outline" className="self-center" onClick={loadMore}>
            Load more
          </Button>
        </>
      )}
    </div>
  );
}
