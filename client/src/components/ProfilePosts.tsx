import { PenLine } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { PostCard } from "@/components/PostCard";
import { EmptyState, ErrorState, PostListSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";
import { fetchPostsBy, type Post } from "@/lib/posts";
import { useRetry } from "@/lib/use-retry";

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "loaded"; posts: Post[]; nextCursor: string | null; loadingMore: boolean; moreFailed: boolean };

/** A User's Posts, newest first, a page at a time. Posts are written on the home page, not here. */
export function ProfilePosts({ username, isOwn }: { username: string; isOwn: boolean }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const { attempt, retry } = useRetry(() => setState({ status: "loading" }));

  useEffect(() => {
    let current = true;
    fetchPostsBy(username)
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
  }, [username, attempt]);

  async function loadMore() {
    if (state.status !== "loaded" || !state.nextCursor) return;
    setState({ ...state, loadingMore: true, moreFailed: false });
    try {
      const page = await fetchPostsBy(username, state.nextCursor);
      setState((previous) =>
        previous.status === "loaded"
          ? {
              ...previous,
              posts: [...previous.posts, ...page.posts],
              nextCursor: page.nextCursor,
              loadingMore: false,
            }
          : previous,
      );
    } catch (error) {
      console.error(error);
      setState((previous) => (previous.status === "loaded" ? { ...previous, loadingMore: false, moreFailed: true } : previous));
    }
  }

  function updatePosts(change: (posts: Post[]) => Post[]) {
    setState((previous) => (previous.status === "loaded" ? { ...previous, posts: change(previous.posts) } : previous));
  }

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Posts</h2>
      {state.status === "loading" && <PostListSkeleton count={2} />}
      {state.status === "error" && <ErrorState message="Couldn't load these Posts." onRetry={retry} />}
      {state.status === "loaded" && (
        <>
          {state.posts.length === 0 ? (
            <EmptyState
              icon={PenLine}
              title={isOwn ? "You haven't posted yet" : "No Posts yet"}
              action={
                isOwn && (
                  <Button asChild>
                    <Link to="/">Write a Post</Link>
                  </Button>
                )
              }
            >
              {isOwn ? "Your Posts will show up here." : `When @${username} posts, it'll show up here.`}
            </EmptyState>
          ) : (
            <div>
              {state.posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  onDeleted={(deleted) => updatePosts((posts) => posts.filter((p) => p.id !== deleted.id))}
                />
              ))}
            </div>
          )}
          {state.moreFailed && (
            <p role="alert" className="text-sm text-destructive">
              Couldn't load more Posts. Please try again.
            </p>
          )}
          {state.nextCursor && (
            <Button variant="outline" className="self-center" disabled={state.loadingMore} onClick={() => void loadMore()}>
              {state.loadingMore ? "Loading…" : "Load more"}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
