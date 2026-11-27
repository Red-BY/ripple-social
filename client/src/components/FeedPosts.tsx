import { Compass, Sparkles } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { Link } from "react-router";
import { PostCard } from "@/components/PostCard";
import { EmptyState, ErrorState, PostListSkeleton, Spinner } from "@/components/states";
import { Button } from "@/components/ui/button";
import { cursorToLoadMore, retriesOnReturn } from "@/lib/paged-list";
import type { Feed, Post } from "@/lib/posts";
import { useLoadingDisplay } from "@/lib/use-loading-display";
import type { PagedList } from "@/lib/use-paged-list";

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

type FeedPostsProps = {
  /** Which Feed `list` pages through, for what an empty one says. */
  feed: Feed;
  /** The Feed's Posts, paged through by whoever renders it (the home page, which adds the Posts you write). */
  list: PagedList<Post>;
  /**
   * Whether the Feed is on screen; a hidden one (the home page keeps the other tab's Feed) never loads more, and
   * switching back to one whose first page failed loads it again.
   */
  active: boolean;
};

/** One Feed, newest first; the next page loads as the reader scrolls to the bottom. */
export function FeedPosts({ feed, list, active }: FeedPostsProps) {
  const { state, loadMore, retry, removeItem } = list;
  const sentinel = useRef<HTMLDivElement>(null);

  // Coming back to this Feed after its first page failed tries again rather than showing the stale error. A layout
  // effect, so the error is gone before the Feed is painted.
  const wasActive = useRef(active);
  useLayoutEffect(() => {
    const returned = active && !wasActive.current;
    wasActive.current = active;
    if (returned && retriesOnReturn(state)) retry();
  }, [active, state, retry]);

  // Infinite scroll: fetch the next page when the sentinel below the last Post comes into view.
  // After a failure it waits for the "Load more" button, so a broken connection doesn't retry in a loop.
  const canAutoLoad = active && cursorToLoadMore(state) !== null && state.status === "loaded" && !state.moreFailed;
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !canAutoLoad) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { rootMargin: "400px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [canAutoLoad, loadMore]);

  // The first page (and a retry of it) shows its skeleton only when it's slow to load; Load more has its spinner.
  const display = useLoadingDisplay(state.status === "loading");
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
  if (display === "skeleton" || state.status === "loading") return <PostListSkeleton />;
  if (state.status === "error") {
    return (
      // Spaced like a Post below whatever heads the Feed (on the home page, the composer's line).
      <div className="pt-4">
        <ErrorState message="Couldn't load this Feed." onRetry={retry} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {state.items.length === 0 ? (
        <div className="pt-4">
          <EmptyFeed feed={feed} />
        </div>
      ) : (
        <div>
          {state.items.map((post) => (
            <PostCard key={post.id} post={post} onDeleted={removeItem} />
          ))}
        </div>
      )}
      <div ref={sentinel} aria-hidden />
      {state.loadingMore && <Spinner label="Loading more Posts" className="self-center" />}
      {state.moreFailed && (
        <>
          <p role="alert" className="text-sm text-destructive">
            Couldn't load more Posts. Please try again.
          </p>
          <Button variant="outline" className="self-center" onClick={() => void loadMore()}>
            Load more
          </Button>
        </>
      )}
    </div>
  );
}
