import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { PostCard } from "@/components/PostCard";
import { PostComments } from "@/components/PostComments";
import { ApiError } from "@/lib/api";
import { fetchPost, type Post } from "@/lib/posts";
import { profilePath } from "@/lib/profiles";

type State = { status: "loading" } | { status: "loaded"; post: Post } | { status: "error"; message: string };

/** A single Post and all its Comments. */
export function PostPage() {
  const { postId = "" } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let current = true;
    setState({ status: "loading" });
    fetchPost(postId)
      .then((post) => current && setState({ status: "loaded", post }))
      .catch((error: unknown) => {
        if (!current) return;
        const message =
          error instanceof ApiError && error.status === 404
            ? "This Post doesn't exist. It may have been deleted."
            : "Couldn't load this Post. Please try again.";
        setState({ status: "error", message });
      });
    return () => {
      current = false;
    };
  }, [postId]);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      {state.status === "loading" && <p className="text-muted-foreground">Loading…</p>}
      {state.status === "error" && <p role="alert">{state.message}</p>}
      {state.status === "loaded" && (
        <>
          <PostCard
            post={state.post}
            showComments={false}
            onDeleted={(post) => navigate(profilePath(post.author.username), { replace: true })}
          />
          <PostComments postId={state.post.id} />
        </>
      )}
    </main>
  );
}
