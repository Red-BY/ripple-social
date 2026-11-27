import { cn } from "cn";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Page } from "@/components/Page";
import { PostCard } from "@/components/PostCard";
import { PostComments, PostCommentsSkeleton } from "@/components/PostComments";
import { PostStats } from "@/components/PostStats";
import { ErrorState } from "@/components/states";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api";
import { fetchPost, type Post } from "@/lib/posts";
import { profilePath } from "@/lib/profiles";
import { useComments } from "@/lib/use-comments";
import { usePageReveal } from "@/lib/use-page-reveal";
import { useRetry } from "@/lib/use-retry";

type State =
  | { status: "loading" }
  | { status: "loaded"; post: Post }
  | { status: "error"; message: string; notFound: boolean };

/** A single Post, its Likes and comment count, and all its Comments, fetched in parallel and revealed together. */
export function PostPage() {
  const { postId = "" } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState<State>({ status: "loading" });
  const resetPost = useCallback(() => setState({ status: "loading" }), []);
  const { attempt, retry: retryPost } = useRetry(resetPost);

  // Moving straight to another Post shows it loading from this render on, not the previous Post.
  const [postFor, setPostFor] = useState(postId);
  if (postFor !== postId) {
    setPostFor(postId);
    setState({ status: "loading" });
  }

  useEffect(() => {
    let current = true;
    fetchPost(postId)
      .then((post) => current && setState({ status: "loaded", post }))
      .catch((error: unknown) => {
        if (!current) return;
        const notFound = error instanceof ApiError && error.status === 404;
        const message = notFound ? "This Post doesn't exist. It may have been deleted." : "Couldn't load this Post.";
        setState({ status: "error", message, notFound });
      });
    return () => {
      current = false;
    };
  }, [postId, attempt]);

  // The Comments load alongside the Post rather than after it.
  const comments = useComments(postId);

  // Once revealed, Try again on the Comments' error reloads only the Comments, under the Post.
  const { status, revealing, skeletonVisible } = usePageReveal(state.status, comments.state.status);

  const retry = useCallback(() => {
    retryPost();
    comments.retry();
  }, [retryPost, comments.retry]);

  if (revealing && status === "mainError" && state.status === "error") {
    return (
      <Page>
        <h1 className="sr-only">Post</h1>
        <ErrorState message={state.message} onRetry={state.notFound ? undefined : retry} />
      </Page>
    );
  }
  const shown = revealing && state.status === "loaded" ? state.post : null;
  // The loaded Comments' own count, so it's right from the first revealed frame and follows adding and deleting;
  // the count the Post came with only while they're unavailable (failed, or loading again).
  const commentCount =
    comments.state.status === "loaded" ? comments.state.comments.length : (shown?.commentCount ?? 0);
  return (
    <Page>
      <h1 className="sr-only">Post</h1>
      {shown ? (
        <>
          <PostCard
            post={shown}
            onPostPage
            onDeleted={(post) => navigate(profilePath(post.author.username), { replace: true })}
          />
          <PostStats post={shown} commentCount={commentCount} />
        </>
      ) : (
        <PostSkeleton visible={skeletonVisible} />
      )}
      {/* Fixed text, so it's there from the start; only the Comments themselves wait for the reveal. */}
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Comments</h2>
        {shown ? (
          <PostComments postId={shown.id} comments={comments} />
        ) : (
          <PostCommentsSkeleton visible={skeletonVisible} />
        )}
      </section>
    </Page>
  );
}

/**
 * Shaped like the Post card and the Likes and Comments strip under it (a one-line Post without an image), so they
 * replace it without shifting what's below. An invisible one keeps their room before the skeleton is due.
 */
function PostSkeleton({ visible }: { visible: boolean }) {
  return (
    <div
      role={visible ? "status" : undefined}
      aria-label={visible ? "Loading Post" : undefined}
      aria-hidden={!visible || undefined}
      // The Page's own gap, so the strip's -mt-6 sits it right under the card as it does on the revealed page.
      className={cn("flex flex-col gap-6", !visible && "invisible")}
    >
      {/* The Post: avatar, then author line and text. */}
      <div className="flex gap-3 border-b py-4">
        <Skeleton className="size-10 shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col gap-1">
          <div className="flex h-5 items-center">
            <Skeleton className="h-4 w-48" />
          </div>
          <div className="flex h-6 items-center">
            <Skeleton className="h-4 w-full" />
          </div>
        </div>
      </div>
      {/* The strip: Like the Post, and its comment count. */}
      <div className="-mt-6 flex items-center gap-x-4 border-b py-2">
        <Skeleton className="h-8 w-16" />
        <Skeleton className="h-8 w-28" />
      </div>
    </div>
  );
}
