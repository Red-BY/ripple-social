import { MessageCircle } from "lucide-react";
import { CommentComposer } from "@/components/CommentComposer";
import { CommentItem } from "@/components/CommentItem";
import { CommentListSkeleton, ErrorState } from "@/components/states";
import type { CommentsLoad } from "@/lib/use-comments";
import { useLoadingDisplay } from "@/lib/use-loading-display";

/** How many Comment-shaped rows stand in for a Post's Comments while they load. */
const COMMENTS_SKELETON_COUNT = 3;

type PostCommentsProps = {
  postId: string;
  /** The Post's Comments, loaded by the Post page, which reveals them with the Post. */
  comments: CommentsLoad;
};

/** All of a Post's Comments, oldest first, with a composer below them. */
export function PostComments({ postId, comments }: PostCommentsProps) {
  const { state, retry, update } = comments;

  // They arrive with the Post; only Try again on their error loads here, showing the skeleton when slow.
  const display = useLoadingDisplay(state.status === "loading");
  if (display !== "content" || state.status === "loading") {
    return <PostCommentsSkeleton visible={display !== "nothing"} />;
  }

  if (state.status === "error") return <ErrorState message="Couldn't load the Comments." onRetry={retry} />;
  return (
    <>
      {state.comments.length === 0 && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <MessageCircle className="size-4" aria-hidden />
          No Comments yet. Start the conversation below.
        </p>
      )}
      {state.comments.length > 0 && (
        <div className="flex flex-col gap-4">
          {state.comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              onDeleted={(deleted) => update((listed) => listed.filter((c) => c.id !== deleted.id))}
            />
          ))}
        </div>
      )}
      <CommentComposer postId={postId} onCommented={(comment) => update((listed) => [...listed, comment])} />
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
