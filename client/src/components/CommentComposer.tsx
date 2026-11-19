import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { createComment, MAX_COMMENT_TEXT_LENGTH, type Comment } from "@/lib/comments";

/** Where the signed-in User writes a Comment on a Post. */
export function CommentComposer({ postId, onCommented }: { postId: string; onCommented: (comment: Comment) => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const comment = await createComment(postId, text);
      setText("");
      onCommented(comment);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <Label htmlFor="comment-text" className="sr-only">
        New Comment
      </Label>
      <Textarea
        id="comment-text"
        placeholder="Write a Comment…"
        maxLength={MAX_COMMENT_TEXT_LENGTH}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-3">
        <span className="text-xs text-muted-foreground">
          {text.length}/{MAX_COMMENT_TEXT_LENGTH}
        </span>
        <Button type="submit" disabled={submitting || text.trim() === ""}>
          Comment
        </Button>
      </div>
    </form>
  );
}
