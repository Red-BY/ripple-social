import { Link, useNavigate } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { PostComposer } from "@/components/PostComposer";
import { postPath } from "@/lib/posts";
import { profilePath } from "@/lib/profiles";
import { Button } from "@/components/ui/button";

/** Placeholder home until the Feeds land: for now, compose a Post and open it. */
export function HomePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-2xl flex-col justify-center gap-6 px-4 py-10">
      <div className="flex flex-col items-center gap-2">
        <h1 className="text-3xl font-semibold">Ripple</h1>
        <p className="text-muted-foreground">Signed in as @{user?.username}</p>
      </div>
      <PostComposer onPosted={(post) => navigate(postPath(post.id))} />
      <div className="flex justify-center gap-2">
        <Button asChild variant="link">
          <Link to={profilePath(user!.username)}>Your profile</Link>
        </Button>
        <Button variant="outline" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    </main>
  );
}
