import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { CharacterRing } from "@/components/CharacterRing";
import { isOverLimit } from "@/components/character-ring";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { createComment, MAX_COMMENT_TEXT_LENGTH } from "@/lib/comments";
import { commentAdded } from "@/lib/remembered";

/** The id of the Comment composer's text box, so other parts of the Post page can move focus to it. */
export const COMMENT_TEXT_ID = "comment-text";

/** Where the signed-in User writes a Comment on a Post; it then shows in every remembered copy of the Post. */
export function CommentComposer({ postId }: { postId: string }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const queryClient = useQueryClient();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const comment = await createComment(postId, text);
      setText("");
      commentAdded(queryClient, comment);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <Label htmlFor={COMMENT_TEXT_ID} className="sr-only">
        New Comment
      </Label>
      <Textarea
        id={COMMENT_TEXT_ID}
        placeholder="Write a Comment…"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-3">
        <CharacterRing text={text} max={MAX_COMMENT_TEXT_LENGTH} />
        <Button type="submit" disabled={submitting || text.trim() === "" || isOverLimit(text, MAX_COMMENT_TEXT_LENGTH)}>
          Comment
        </Button>
      </div>
    </form>
  );
}
