import { useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Page } from "@/components/Page";
import { PostCard } from "@/components/PostCard";
import { PostComments, PostCommentsSkeleton } from "@/components/PostComments";
import { PostStats } from "@/components/PostStats";
import { ErrorState } from "@/components/states";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api";
import { rememberedLoadStatus } from "@/lib/page-reveal";
import { profilePath } from "@/lib/profiles";
import { commentsQuery, commentsQueryKey, postDeleted, postQuery, postQueryKey } from "@/lib/remembered";
import { useArrivalStaleTime } from "@/lib/use-arrival-stale-time";
import { usePageReveal } from "@/lib/use-page-reveal";

/**
 * A single Post, its Likes and comment count, and all its Comments, fetched in parallel and revealed together.
 * Both are remembered for the session: coming back shows them at once and refreshes them quietly. A Post opened from
 * its card shows from the card's copy in the first frame, as a remembered one does, while only its Comments load.
 */
export function PostPage() {
  const { postId = "" } = useParams();
  // Each Post starts afresh, so moving straight to a remembered one shows it at once, even from a skeleton still
  // within its shortest showing, and to one that isn't remembered reveals it as a first load does.
  return <PostView key={postId} postId={postId} />;
}

function PostView({ postId }: { postId: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Set once a refresh finds the Post that was showing deleted; from then on nothing here loads again.
  const [gone, setGone] = useState(false);
  // The Comments load alongside the Post rather than after it. A preload of either that's still running or just
  // finished is this arrival's load, so it isn't refreshed again.
  const postStaleTime = useArrivalStaleTime(postQueryKey(postId));
  const commentsStaleTime = useArrivalStaleTime(commentsQueryKey(postId));
  const post = useQuery({ ...postQuery(queryClient, postId), staleTime: postStaleTime, enabled: !gone });
  const comments = useQuery({ ...commentsQuery(postId), staleTime: commentsStaleTime, enabled: !gone });

  // The Post shown (from its card or remembered) may be out of date: a refresh that finds it deleted forgets it
  // everywhere, as deleting your own does. Any other failed refresh keeps it on screen, and is only logged.
  if (!gone && post.data !== undefined && isNotFound(post.error)) setGone(true);
  useEffect(() => {
    if (gone) postDeleted(queryClient, postId);
  }, [gone, queryClient, postId]);

  // A Post there from the first frame shows at once, its Comments loading under it; otherwise both reveal together.
  // Once revealed, Try again on the Comments' error reloads only the Comments, under the Post.
  const { status, revealing, skeletonVisible } = usePageReveal(rememberedLoadStatus(post), rememberedLoadStatus(comments), {
    revealMainAtOnce: true,
  });

  if (gone || (revealing && status === "mainError")) {
    const notFound = gone || isNotFound(post.error);
    const retry = () => {
      void post.refetch();
      void comments.refetch();
    };
    return (
      <Page>
        <h1 className="sr-only">Post</h1>
        <ErrorState
          message={notFound ? "This Post doesn't exist. It may have been deleted." : "Couldn't load this Post."}
          onRetry={notFound ? undefined : retry}
        />
      </Page>
    );
  }
  const shown = revealing ? (post.data ?? null) : null;
  // The loaded Comments' own count, so it's right from the first revealed frame and follows adding and deleting;
  // the count the Post came with only while they're unavailable (failed, or loading again).
  const commentCount = comments.data?.length ?? shown?.commentCount ?? 0;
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
          <PostComments postId={shown.id} query={comments} />
        ) : (
          <PostCommentsSkeleton visible={skeletonVisible} />
        )}
      </section>
    </Page>
  );
}

function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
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
