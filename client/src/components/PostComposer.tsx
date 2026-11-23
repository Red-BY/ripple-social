import { ImagePlus, X } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Avatar } from "@/components/Avatar";
import { CharacterRing } from "@/components/CharacterRing";
import { isOverLimit } from "@/components/character-ring";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { ACCEPTED_IMAGE_TYPES, imageFileProblem } from "@/lib/images";
import { createPost, MAX_POST_TEXT_LENGTH, type Post } from "@/lib/posts";

/**
 * Where the signed-in User writes a new Post: text, one image, or both. Laid out like a Post in the Feed below it
 * (avatar beside borderless text, a line underneath), so writing one looks like the Post it becomes.
 */
export function PostComposer({ onPosted }: { onPosted: (post: Post) => void }) {
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const preview = useObjectUrl(image);

  function handleImageChosen(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Clear the input so choosing the same file again (after removing it) still fires a change.
    event.target.value = "";
    if (!file) return;
    const problem = imageFileProblem(file);
    setError(problem);
    if (!problem) setImage(file);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const post = await createPost(text, image);
      setText("");
      setImage(null);
      onPosted(post);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex gap-3 border-b pt-4 pb-3">
      {user && <Avatar displayName={user.displayName} src={user.avatarUrl} />}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <Label htmlFor="post-text" className="sr-only">
          New Post
        </Label>
        <Textarea
          id="post-text"
          placeholder="What's happening?"
          className="min-h-12 resize-none rounded-none border-0 bg-transparent p-0 pt-2 text-base shadow-none focus-visible:ring-0 md:text-base dark:bg-transparent"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        {preview && (
          <div className="relative self-start">
            <img src={preview} alt="The image to post" className="max-h-64 rounded-md border object-contain" />
            <Button
              type="button"
              variant="secondary"
              size="icon-sm"
              className="absolute top-2 right-2 rounded-full"
              aria-label="Remove image"
              disabled={submitting}
              onClick={() => setImage(null)}
            >
              <X />
            </Button>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex items-center gap-3 border-t pt-3">
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPTED_IMAGE_TYPES.join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={handleImageChosen}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-2.5 text-muted-foreground"
            disabled={submitting}
            onClick={() => fileInput.current?.click()}
          >
            <ImagePlus />
            {image ? "Change image" : "Add image"}
          </Button>
          <CharacterRing text={text} max={MAX_POST_TEXT_LENGTH} className="ml-auto" />
          <Button type="submit" size="sm" disabled={submitting || (text.trim() === "" && !image) || isOverLimit(text, MAX_POST_TEXT_LENGTH)}>
            {submitting ? "Posting…" : "Post"}
          </Button>
        </div>
      </div>
    </form>
  );
}

/** A URL showing this file, revoked when the file changes or the component unmounts. */
function useObjectUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return url;
}
