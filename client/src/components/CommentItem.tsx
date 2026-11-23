import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { LikeButton } from "@/components/LikeButton";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { deleteComment, type Comment } from "@/lib/comments";
import { profilePath } from "@/lib/profiles";
import { formatPostTime } from "./post-time";

type CommentItemProps = {
  comment: Comment;
  /** Given, the signed-in author can delete this Comment, and this is called once they have. Omit for a read-only preview. */
  onDeleted?: (comment: Comment) => void;
};

/** A Comment with its author, time, and Likes. */
export function CommentItem({ comment, onDeleted }: CommentItemProps) {
  const { user } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canDelete = onDeleted !== undefined && comment.author.username === user?.username;

  async function handleDelete() {
    if (!onDeleted || !window.confirm("Delete this Comment? This can't be undone.")) return;
    setError(null);
    setDeleting(true);
    try {
      await deleteComment(comment.id);
      onDeleted(comment);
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
        <LikeButton target={{ kind: "comment", id: comment.id }} initial={comment} />
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
