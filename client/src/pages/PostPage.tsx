import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Page } from "@/components/Page";
import { PostCard } from "@/components/PostCard";
import { PostComments } from "@/components/PostComments";
import { PostStats } from "@/components/PostStats";
import { ErrorState, PostListSkeleton } from "@/components/states";
import { ApiError } from "@/lib/api";
import { fetchPost, type Post } from "@/lib/posts";
import { profilePath } from "@/lib/profiles";
import { useRetry } from "@/lib/use-retry";

type State =
  | { status: "loading" }
  | { status: "loaded"; post: Post }
  | { status: "error"; message: string; notFound: boolean };

/** A single Post, its Likes and comment count, and all its Comments. */
export function PostPage() {
  const { postId = "" } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState<State>({ status: "loading" });
  // From the loaded Comments once they arrive; until then, the count the Post came with.
  const [commentCount, setCommentCount] = useState<number | null>(null);
  const { attempt, retry } = useRetry(() => setState({ status: "loading" }));

  useEffect(() => {
    let current = true;
    setState({ status: "loading" });
    setCommentCount(null);
    fetchPost(postId)
      .then((post) => current && setState({ status: "loaded", post }))
      .catch((error: unknown) => {
        if (!current) return;
        const notFound = error instanceof ApiError && error.status === 404;
        const message = notFound ? "This Post doesn't exist. It may have been deleted." : "Couldn't load this Post.";
        setState({ status: "error", message, notFound });
      });
    return () => {
      current = false;
    };
  }, [postId, attempt]);

  return (
    <Page>
      <h1 className="sr-only">Post</h1>
      {state.status === "loading" && <PostListSkeleton count={1} />}
      {state.status === "error" && <ErrorState message={state.message} onRetry={state.notFound ? undefined : retry} />}
      {state.status === "loaded" && (
        <>
          <PostCard
            post={state.post}
            onPostPage
            onDeleted={(post) => navigate(profilePath(post.author.username), { replace: true })}
          />
          <PostStats post={state.post} commentCount={commentCount ?? state.post.commentCount} />
          <PostComments postId={state.post.id} onCountChange={setCommentCount} />
        </>
      )}
    </Page>
  );
}
