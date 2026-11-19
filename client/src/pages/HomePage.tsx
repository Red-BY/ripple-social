import { useNavigate } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { PostComposer } from "@/components/PostComposer";
import { postPath } from "@/lib/posts";

/** Placeholder home until the Feeds land: for now, compose a Post and open it. */
export function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <p className="text-muted-foreground">Signed in as @{user?.username}</p>
      <PostComposer onPosted={(post) => navigate(postPath(post.id))} />
    </main>
  );
}
