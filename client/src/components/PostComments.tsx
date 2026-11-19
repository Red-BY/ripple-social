import { useEffect, useState } from "react";
import { CommentComposer } from "@/components/CommentComposer";
import { CommentItem } from "@/components/CommentItem";
import { fetchComments, type Comment } from "@/lib/comments";
import { formatCommentCount } from "./comment-count";

type State = { status: "loading" } | { status: "error" } | { status: "loaded"; comments: Comment[] };

/** All of a Post's Comments, oldest first, with a composer below them. */
export function PostComments({ postId }: { postId: string }) {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let current = true;
    setState({ status: "loading" });
    fetchComments(postId)
      .then((comments) => current && setState({ status: "loaded", comments }))
      .catch((error: unknown) => {
        console.error(error);
        if (current) setState({ status: "error" });
      });
    return () => {
      current = false;
    };
  }, [postId]);

  function updateComments(change: (comments: Comment[]) => Comment[]) {
    setState((previous) => (previous.status === "loaded" ? { ...previous, comments: change(previous.comments) } : previous));
  }

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">
        {state.status === "loaded" ? formatCommentCount(state.comments.length) : "Comments"}
      </h2>
      {state.status === "loading" && <p className="text-muted-foreground">Loading…</p>}
      {state.status === "error" && <p role="alert">Couldn't load the Comments. Please try again.</p>}
      {state.status === "loaded" && (
        <>
          {state.comments.length > 0 && (
            <div className="flex flex-col gap-4">
              {state.comments.map((comment) => (
                <CommentItem
                  key={comment.id}
                  comment={comment}
                  onDeleted={(deleted) => updateComments((comments) => comments.filter((c) => c.id !== deleted.id))}
                />
              ))}
            </div>
          )}
          <CommentComposer
            postId={postId}
            onCommented={(comment) => updateComments((comments) => [...comments, comment])}
          />
        </>
      )}
    </section>
  );
}
