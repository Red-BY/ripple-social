import { Link } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { profilePath } from "@/lib/profiles";
import { Button } from "@/components/ui/button";

/** Placeholder home until the Feeds land. */
export function HomePage() {
  const { user, signOut } = useAuth();

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 px-4">
      <h1 className="text-3xl font-semibold">Ripple</h1>
      <p className="text-muted-foreground">Signed in as @{user?.username}</p>
      <Button asChild variant="link">
        <Link to={profilePath(user!.username)}>Your profile</Link>
      </Button>
      <Button variant="outline" onClick={() => void signOut()}>
        Sign out
      </Button>
    </main>
  );
}
