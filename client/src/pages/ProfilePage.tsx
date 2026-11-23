import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Avatar } from "@/components/Avatar";
import { FollowButton } from "@/components/FollowButton";
import { ProfilePosts } from "@/components/ProfilePosts";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import type { Relationship } from "@/lib/follows";
import { fetchProfile, followersPath, type Profile } from "@/lib/profiles";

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
      {state.status === "loading" && <p className="text-muted-foreground">Loading…</p>}
      {state.status === "error" && <p role="alert">{state.message}</p>}
      {state.status === "loaded" && (
        <ProfileDetails
          profile={state.profile}
          isOwn={state.profile.username === user?.username}
          onRelationshipChange={(relationship) =>
            setState((previous) =>
              previous.status === "loaded"
                ? { ...previous, profile: withRelationship(previous.profile, relationship) }
                : previous,
            )
          }
        />
      )}
    </main>
  );
}

/** The Profile after the signed-in User's relationship to it changes; unfollowing drops a follower. */
function withRelationship(profile: Profile, relationship: Relationship): Profile {
  const unfollowed = profile.relationship === "following" && relationship !== "following";
  return { ...profile, relationship, followerCount: profile.followerCount - (unfollowed ? 1 : 0) };
}

type ProfileDetailsProps = {
  profile: Profile;
  isOwn: boolean;
  onRelationshipChange: (relationship: Relationship) => void;
};

function ProfileDetails({ profile, isOwn, onRelationshipChange }: ProfileDetailsProps) {
  return (
    <>
      <section className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <Avatar displayName={profile.displayName} src={profile.avatarUrl} className="size-24 text-3xl" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold break-words">{profile.displayName}</h1>
              <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
                @{profile.username}
                {profile.isGuest && (
                  <span
                    className="rounded-full border px-2 py-0.5 text-xs font-medium"
                    title="Trying Ripple without registering"
                  >
                    Guest
                  </span>
                )}
              </p>
            </div>
            {isOwn && (
              <Button asChild variant="outline" size="sm">
                <Link to="/profile/edit">Edit profile</Link>
              </Button>
            )}
            {profile.relationship && (
              <FollowButton
                username={profile.username}
                relationship={profile.relationship}
                onChange={onRelationshipChange}
              />
            )}
          </div>
          {profile.bio && <p className="whitespace-pre-line break-words">{profile.bio}</p>}
          <p className="flex gap-4 text-sm">
            <Link to={followersPath(profile.username)} className="hover:underline">
              <strong>{profile.followerCount}</strong>{" "}
              <span className="text-muted-foreground">{profile.followerCount === 1 ? "follower" : "followers"}</span>
            </Link>
            <span>
              <strong>{profile.followingCount}</strong> <span className="text-muted-foreground">following</span>
            </span>
          </p>
        </div>
      </section>
      <ProfilePosts key={profile.username} username={profile.username} isOwn={isOwn} />
    </>
  );
}
