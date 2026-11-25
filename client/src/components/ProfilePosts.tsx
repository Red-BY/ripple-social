import { PenLine } from "lucide-react";
import { useCallback } from "react";
import { Link } from "react-router";
import { PostCard } from "@/components/PostCard";
import { EmptyState, ErrorState, PostListSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";
import { fetchPostsBy } from "@/lib/posts";
import { usePagedList } from "@/lib/use-paged-list";

/** A User's Posts, newest first, a page at a time. Posts are written on the home page, not here. */
export function ProfilePosts({ username, isOwn }: { username: string; isOwn: boolean }) {
  const fetchPage = useCallback(
    (cursor?: string) => fetchPostsBy(username, cursor).then(({ posts, nextCursor }) => ({ items: posts, nextCursor })),
    [username],
  );
  const { state, loadMore, retry, removeItem } = usePagedList(fetchPage);

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Posts</h2>
      {state.status === "loading" && <PostListSkeleton count={2} />}
      {state.status === "error" && <ErrorState message="Couldn't load these Posts." onRetry={retry} />}
      {state.status === "loaded" && (
        <>
          {state.items.length === 0 ? (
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
              {state.items.map((post) => (
                <PostCard key={post.id} post={post} onDeleted={removeItem} />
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
