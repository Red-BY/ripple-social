import { Compass, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { PostCard } from "@/components/PostCard";
import { EmptyState, ErrorState, PostListSkeleton, Spinner } from "@/components/states";
import { Button } from "@/components/ui/button";
import { fetchFeed, type Feed, type Post } from "@/lib/posts";
import { useRetry } from "@/lib/use-retry";

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "loaded"; posts: Post[]; nextCursor: string | null; loadingMore: boolean; moreFailed: boolean };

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
  /** Fixed for the component's lifetime: render each Feed with its own key, so one Feed's pages never land in another. */
  feed: Feed;
  /** A Post the signed-in User just wrote, to show at the top even if the first page was fetched before it existed. */
  justPosted: Post | null;
  /** Called once justPosted is on screen, so it isn't shown again (say, after the author deletes it). */
  onJustPostedShown: () => void;
};

/** One Feed, newest first; the next page loads as the reader scrolls to the bottom. */
export function FeedPosts({ feed, justPosted, onJustPostedShown }: FeedPostsProps) {
  const [state, setState] = useState<State>({ status: "loading" });
  const { attempt, retry } = useRetry(() => setState({ status: "loading" }));
  const sentinel = useRef<HTMLDivElement>(null);
  const loadingMore = useRef(false);

  useEffect(() => {
    let current = true;
    fetchFeed(feed)
      .then(
        ({ posts, nextCursor }) =>
          current && setState({ status: "loaded", posts, nextCursor, loadingMore: false, moreFailed: false }),
      )
      .catch((error: unknown) => {
        console.error(error);
        if (current) setState({ status: "error" });
      });
    return () => {
      current = false;
    };
  }, [feed, attempt]);

  // Shown once the first page is in; until then it waits, since that page may predate it.
  useEffect(() => {
    if (!justPosted || state.status !== "loaded") return;
    setState((previous) =>
      previous.status === "loaded" && !previous.posts.some((p) => p.id === justPosted.id)
        ? { ...previous, posts: [justPosted, ...previous.posts] }
        : previous,
    );
    onJustPostedShown();
  }, [justPosted, state.status, onJustPostedShown]);

  const nextCursor = state.status === "loaded" ? state.nextCursor : null;
  const loadMore = useCallback(async () => {
    if (!nextCursor || loadingMore.current) return;
    loadingMore.current = true;
    setState((previous) => (previous.status === "loaded" ? { ...previous, loadingMore: true, moreFailed: false } : previous));
    try {
      const page = await fetchFeed(feed, nextCursor);
      setState((previous) =>
        previous.status === "loaded"
          ? { ...previous, posts: [...previous.posts, ...page.posts], nextCursor: page.nextCursor, loadingMore: false }
          : previous,
      );
    } catch (error) {
      console.error(error);
      setState((previous) => (previous.status === "loaded" ? { ...previous, loadingMore: false, moreFailed: true } : previous));
    } finally {
      loadingMore.current = false;
    }
  }, [feed, nextCursor]);

  // Infinite scroll: fetch the next page when the sentinel below the last Post comes into view.
  // After a failure it waits for the "Load more" button, so a broken connection doesn't retry in a loop.
  const canAutoLoad = state.status === "loaded" && state.nextCursor !== null && !state.loadingMore && !state.moreFailed;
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

  function removePost(deleted: Post) {
    setState((previous) =>
      previous.status === "loaded" ? { ...previous, posts: previous.posts.filter((p) => p.id !== deleted.id) } : previous,
    );
  }

  if (state.status === "loading") return <PostListSkeleton />;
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
      {state.posts.length === 0 ? (
        <div className="pt-4">
          <EmptyFeed feed={feed} />
        </div>
      ) : (
        <div>
          {state.posts.map((post) => (
            <PostCard key={post.id} post={post} onDeleted={removePost} />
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
