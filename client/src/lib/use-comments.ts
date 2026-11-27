import { useCallback, useEffect, useState } from "react";
import { type Comment, fetchComments } from "./comments";
import { useRetry } from "./use-retry";

export type CommentsState = { status: "loading" } | { status: "error" } | { status: "loaded"; comments: Comment[] };

/** A Post's Comments being loaded, as `useComments` returns them. */
export type CommentsLoad = {
  state: CommentsState;
  /** After they failed: load them again. */
  retry: () => void;
  /** Change the loaded Comments in place, such as one added or deleted; does nothing until they've loaded. */
  update: (change: (comments: Comment[]) => Comment[]) => void;
};

/**
 * All of a Post's Comments, oldest first, loaded whenever `postId` changes. A response that arrives after the Post has
 * changed, a retry, or leaving the page, is ignored.
 */
export function useComments(postId: string): CommentsLoad {
  const [state, setState] = useState<CommentsState>({ status: "loading" });
  const reset = useCallback(() => setState({ status: "loading" }), []);
  const { attempt, retry } = useRetry(reset);

  // Moving straight to another Post shows its Comments loading from this render on, not the previous Post's.
  const [commentsFor, setCommentsFor] = useState(postId);
  if (commentsFor !== postId) {
    setCommentsFor(postId);
    setState({ status: "loading" });
  }

  useEffect(() => {
    let current = true;
    fetchComments(postId)
      .then((comments) => current && setState({ status: "loaded", comments }))
      .catch((error: unknown) => {
        console.error(error);
        if (current) setState({ status: "error" });
      });
    return () => {
      current = false;
    };
  }, [postId, attempt]);

  const update = useCallback((change: (comments: Comment[]) => Comment[]) => {
    setState((previous) => (previous.status === "loaded" ? { ...previous, comments: change(previous.comments) } : previous));
  }, []);

  return { state, retry, update };
}
