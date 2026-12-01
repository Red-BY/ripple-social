import type { UseQueryResult } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { CommentComposer } from "@/components/CommentComposer";
import { CommentItem } from "@/components/CommentItem";
import { CommentListSkeleton, ErrorState } from "@/components/states";
import type { Comment } from "@/lib/comments";
import { useLoadingDisplay } from "@/lib/use-loading-display";

/** How many Comment-shaped rows stand in for a Post's Comments while they load. */
const COMMENTS_SKELETON_COUNT = 3;

type PostCommentsProps = {
  postId: string;
  /** The Post's remembered Comments, loaded by the Post page, which reveals them with the Post. */
  query: UseQueryResult<Comment[]>;
};

/**
 * All of a Post's Comments, oldest first, with a composer below them. Adding, deleting, or Liking one changes every
 * remembered copy, so these follow.
 */
export function PostComments({ postId, query }: PostCommentsProps) {
  const { data: comments, refetch } = query;

  // They arrive with the Post (or are remembered); only Try again on their error loads here, showing the skeleton
  // when slow.
  const display = useLoadingDisplay(query.status === "pending");
  if (display !== "content" || query.status === "pending") {
    return <PostCommentsSkeleton visible={display !== "nothing"} />;
  }

  if (comments === undefined) return <ErrorState message="Couldn't load the Comments." onRetry={() => void refetch()} />;
  return (
    <>
      {comments.length === 0 && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <MessageCircle className="size-4" aria-hidden />
          No Comments yet. Start the conversation below.
        </p>
      )}
      {comments.length > 0 && (
        <div className="flex flex-col gap-4">
          {comments.map((comment) => (
            <CommentItem key={comment.id} comment={comment} deletable />
          ))}
        </div>
      )}
      <CommentComposer postId={postId} />
    </>
  );
}

/** Comment-shaped rows where a Post's Comments will be; an invisible one keeps their room before the skeleton is due. */
export function PostCommentsSkeleton({ visible }: { visible: boolean }) {
  return visible ? (
    <CommentListSkeleton count={COMMENTS_SKELETON_COUNT} />
  ) : (
    <div className="invisible" aria-hidden>
      <CommentListSkeleton count={COMMENTS_SKELETON_COUNT} />
    </div>
  );
}
