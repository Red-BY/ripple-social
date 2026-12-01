import type { InfiniteData, UseInfiniteQueryResult } from "@tanstack/react-query";
import { PenLine } from "lucide-react";
import { Link } from "react-router";
import { PostCard } from "@/components/PostCard";
import { EmptyState, ErrorState, PostListSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";
import type { PagedPosts } from "@/lib/posts";
import { useLoadingDisplay } from "@/lib/use-loading-display";

/** How many Post-shaped rows stand in for a Profile's Posts while they load: roughly a screen's worth. */
const PROFILE_POSTS_SKELETON_COUNT = 4;

type ProfilePostsProps = {
  username: string;
  isOwn: boolean;
  /**
   * The User's remembered Posts, loaded by the Profile page, which reveals their first page with the header. A quiet
   * refresh refetches every loaded page; one that fails keeps them, with no error shown.
   */
  query: UseInfiniteQueryResult<InfiniteData<PagedPosts>>;
};

/** A User's Posts, newest first, a page at a time. Posts are written on the home page, not here. */
export function ProfilePosts({ username, isOwn, query }: ProfilePostsProps) {
  const { data, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError, fetchNextPage, refetch } = query;

  // The first page arrives with the header (or is remembered); only Try again on its error loads here, showing the
  // skeleton when slow.
  const display = useLoadingDisplay(query.status === "pending");
  if (display !== "content" || query.status === "pending") {
    return <ProfilePostsSkeleton visible={display !== "nothing"} />;
  }
  if (data === undefined) return <ErrorState message="Couldn't load these Posts." onRetry={() => void refetch()} />;

  const posts = data.pages.flatMap((page) => page.posts);
  return (
    <>
      {posts.length === 0 ? (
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
          {posts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}
      {isFetchNextPageError && !isFetching && (
        <p role="alert" className="text-sm text-destructive">
          Couldn't load more Posts. Please try again.
        </p>
      )}
      {hasNextPage && (
        // Not while the Posts are refreshing: loading the next page would cancel the refresh, which may change it.
        <Button
          variant="outline"
          className="self-center"
          disabled={isFetching}
          onClick={() => void fetchNextPage({ cancelRefetch: false })}
        >
          {isFetchingNextPage ? "Loading…" : "Load more"}
        </Button>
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
