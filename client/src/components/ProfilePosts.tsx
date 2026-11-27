import { PenLine } from "lucide-react";
import { Link } from "react-router";
import { PostCard } from "@/components/PostCard";
import { EmptyState, ErrorState, PostListSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";
import type { Post } from "@/lib/posts";
import { useLoadingDisplay } from "@/lib/use-loading-display";
import type { PagedList } from "@/lib/use-paged-list";

/** How many Post-shaped rows stand in for a Profile's Posts while they load: roughly a screen's worth. */
const PROFILE_POSTS_SKELETON_COUNT = 4;

type ProfilePostsProps = {
  username: string;
  isOwn: boolean;
  /** The User's Posts, paged through by the Profile page, which reveals their first page with the header. */
  list: PagedList<Post>;
};

/** A User's Posts, newest first, a page at a time. Posts are written on the home page, not here. */
export function ProfilePosts({ username, isOwn, list }: ProfilePostsProps) {
  const { state, loadMore, retry, removeItem } = list;

  // The first page arrives with the header; only Try again on its error loads here, showing the skeleton when slow.
  const display = useLoadingDisplay(state.status === "loading");
  if (display !== "content" || state.status === "loading") {
    return <ProfilePostsSkeleton visible={display !== "nothing"} />;
  }

  return (
    <>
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
    </>
  );
}

/** Post-shaped rows where a Profile's Posts will be; an invisible one keeps their room before the skeleton is due. */
export function ProfilePostsSkeleton({ visible }: { visible: boolean }) {
  return visible ? (
    <PostListSkeleton count={PROFILE_POSTS_SKELETON_COUNT} />
  ) : (
    <div className="invisible" aria-hidden>
      <PostListSkeleton count={PROFILE_POSTS_SKELETON_COUNT} />
    </div>
  );
}
