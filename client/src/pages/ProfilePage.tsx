import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { fetchProfile, type Profile } from "@/lib/profiles";

type State = { status: "loading" } | { status: "loaded"; profile: Profile } | { status: "error"; message: string };

export function ProfilePage() {
  const { username = "" } = useParams();
  const { user } = useAuth();
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let current = true;
    setState({ status: "loading" });
    fetchProfile(username)
      .then((profile) => current && setState({ status: "loaded", profile }))
      .catch((error: unknown) => {
        if (!current) return;
        const message =
          error instanceof ApiError && error.status === 404
            ? `There's no User called @${username}.`
            : "Couldn't load this Profile. Please try again.";
        setState({ status: "error", message });
      });
    return () => {
      current = false;
    };
  }, [username]);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-10">
      <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
        ← Home
      </Link>
      {state.status === "loading" && <p className="text-muted-foreground">Loading…</p>}
      {state.status === "error" && <p role="alert">{state.message}</p>}
      {state.status === "loaded" && (
        <ProfileDetails profile={state.profile} isOwn={state.profile.username === user?.username} />
      )}
    </main>
  );
}

function ProfileDetails({ profile, isOwn }: { profile: Profile; isOwn: boolean }) {
  return (
    <>
      <section className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <Avatar displayName={profile.displayName} className="size-24 text-3xl" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold break-words">{profile.displayName}</h1>
              <p className="text-muted-foreground">@{profile.username}</p>
            </div>
            {isOwn && (
              <Button asChild variant="outline" size="sm">
                <Link to="/profile/edit">Edit profile</Link>
              </Button>
            )}
          </div>
          {profile.bio && <p className="whitespace-pre-line break-words">{profile.bio}</p>}
          <p className="flex gap-4 text-sm">
            <span>
              <strong>{profile.followerCount}</strong>{" "}
              <span className="text-muted-foreground">{profile.followerCount === 1 ? "follower" : "followers"}</span>
            </span>
            <span>
              <strong>{profile.followingCount}</strong> <span className="text-muted-foreground">following</span>
            </span>
          </p>
        </div>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Posts</h2>
        <p className="text-muted-foreground">No Posts yet.</p>
      </section>
    </>
  );
}
