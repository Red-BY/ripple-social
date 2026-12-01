import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { LikeButton } from "@/components/LikeButton";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { deleteComment, type Comment } from "@/lib/comments";
import { profilePath } from "@/lib/profiles";
import { commentDeleted } from "@/lib/remembered";
import { formatPostTime } from "./post-time";

type CommentItemProps = {
  comment: Comment;
  /**
   * The signed-in author can delete this Comment (on the Post page), which then leaves every remembered copy of it.
   * Off for a read-only preview, such as a Post card's newest Comments.
   */
  deletable?: boolean;
};

/** A Comment with its author, time, and Likes. */
export function CommentItem({ comment, deletable = false }: CommentItemProps) {
  const { user } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const canDelete = deletable && comment.author.username === user?.username;

  async function handleDelete() {
    if (!window.confirm("Delete this Comment? This can't be undone.")) return;
    setError(null);
    setDeleting(true);
    try {
      await deleteComment(comment.id);
      commentDeleted(queryClient, comment);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Couldn't delete this Comment. Please try again.");
      setDeleting(false);
    }
  }

  return (
    <div className="flex flex-col gap-0.5 text-sm">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <Link to={profilePath(comment.author.username)} className="min-w-0 font-semibold [overflow-wrap:anywhere] hover:underline">
          {comment.author.displayName}
        </Link>
        <span className="text-muted-foreground">@{comment.author.username}</span>
        <span className="text-muted-foreground" aria-hidden>
          ·
        </span>
        <time
          className="text-muted-foreground"
          dateTime={comment.createdAt}
          title={new Date(comment.createdAt).toLocaleString()}
        >
          {formatPostTime(comment.createdAt)}
        </time>
        {canDelete && (
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto h-auto px-2 py-0 text-muted-foreground"
            disabled={deleting}
            onClick={() => void handleDelete()}
          >
            Delete
          </Button>
        )}
      </div>
      <p className="whitespace-pre-line break-words">{comment.text}</p>
      <div>
        <LikeButton target={{ kind: "comment", id: comment.id, postId: comment.postId }} initial={comment} />
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
