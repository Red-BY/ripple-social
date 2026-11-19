import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { createPost, MAX_POST_TEXT_LENGTH, type Post } from "@/lib/posts";

/** Where the signed-in User writes a new text Post. */
export function PostComposer({ onPosted }: { onPosted: (post: Post) => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const post = await createPost(text);
      setText("");
      onPosted(post);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <Label htmlFor="post-text" className="sr-only">
        New Post
      </Label>
      <Textarea
        id="post-text"
        placeholder="What's happening?"
        maxLength={MAX_POST_TEXT_LENGTH}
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
          {text.length}/{MAX_POST_TEXT_LENGTH}
        </span>
        <Button type="submit" disabled={submitting || text.trim() === ""}>
          Post
        </Button>
      </div>
    </form>
  );
}
