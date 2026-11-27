import { cn } from "cn";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Avatar } from "@/components/Avatar";
import { FollowButton } from "@/components/FollowButton";
import { Page } from "@/components/Page";
import { ProfilePosts, ProfilePostsSkeleton } from "@/components/ProfilePosts";
import { ErrorState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api";
import type { Relationship } from "@/lib/follows";
import { fetchPostsBy } from "@/lib/posts";
import { profilePageStatus } from "@/lib/profile-page";
import { fetchProfile, followersPath, type Profile } from "@/lib/profiles";
import { useLoadingDisplay } from "@/lib/use-loading-display";
import { usePagedList } from "@/lib/use-paged-list";
import { useRetry } from "@/lib/use-retry";

type State =
  | { status: "loading" }
  | { status: "loaded"; profile: Profile }
  | { status: "error"; message: string; notFound: boolean };

/** A User's Profile and their Posts, fetched in parallel and revealed together. */
export function ProfilePage() {
  const { username = "" } = useParams();
  const { user } = useAuth();
  const [state, setState] = useState<State>({ status: "loading" });
  const resetProfile = useCallback(() => setState({ status: "loading" }), []);
  const { attempt, retry: retryProfile } = useRetry(resetProfile);

  // Moving straight to another Profile shows it loading from this render on, not the previous User's header.
  const [profileFor, setProfileFor] = useState(username);
  if (profileFor !== username) {
    setProfileFor(username);
    setState({ status: "loading" });
  }

  useEffect(() => {
    let current = true;
    fetchProfile(username)
      .then((profile) => current && setState({ status: "loaded", profile }))
      .catch((error: unknown) => {
        if (!current) return;
        const notFound = error instanceof ApiError && error.status === 404;
        const message = notFound ? `There's no User called @${username}.` : "Couldn't load this Profile.";
        setState({ status: "error", message, notFound });
      });
    return () => {
      current = false;
    };
  }, [username, attempt]);

  // The first page of Posts loads alongside the Profile rather than after it.
  const fetchPage = useCallback(
    (cursor?: string) => fetchPostsBy(username, cursor).then(({ posts, nextCursor }) => ({ items: posts, nextCursor })),
    [username],
  );
  const posts = usePagedList(fetchPage);

  // Whether this Profile has been revealed since it last started loading; after that, Try again on the Posts' error
  // reloads only the Posts, under the header.
  const [revealed, setRevealed] = useState(false);
  if (revealed && state.status === "loading") setRevealed(false);
  const status = profilePageStatus({ profile: state.status, posts: posts.state.status, revealed });
  if (!revealed && status === "ready") setRevealed(true);

  const retry = useCallback(() => {
    retryProfile();
    posts.retry();
  }, [retryProfile, posts.retry]);

  const display = useLoadingDisplay(status === "loading");
  // While loading, only the render React discards when the load starts is "content"; it shows the skeleton too.
  const revealing = display === "content" && status !== "loading";
  const skeletonVisible = display !== "nothing";

  if (revealing && status === "profileError" && state.status === "error") {
    return (
      <Page className="gap-8">
        <ErrorState message={state.message} onRetry={state.notFound ? undefined : retry} />
      </Page>
    );
  }
  const shown = revealing && state.status === "loaded" ? state.profile : null;
  const isOwn = shown !== null && shown.username === user?.username;
  return (
    <Page className="gap-8">
      {shown ? (
        <ProfileDetails
          profile={shown}
          isOwn={isOwn}
          onRelationshipChange={(relationship) =>
            setState((previous) =>
              previous.status === "loaded"
                ? { ...previous, profile: withRelationship(previous.profile, relationship) }
                : previous,
            )
          }
        />
      ) : (
        <ProfileSkeleton visible={skeletonVisible} />
      )}
      {/* Fixed text, so it's there from the start; only the Posts themselves wait for the reveal. */}
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Posts</h2>
        {shown ? (
          <ProfilePosts username={shown.username} isOwn={isOwn} list={posts} />
        ) : (
          <ProfilePostsSkeleton visible={skeletonVisible} />
        )}
      </section>
    </Page>
  );
}

/** A line of text's height, holding a skeleton bar narrower than it, so the skeleton matches the header's layout. */
function SkeletonLine({ className, bar }: { className: string; bar: string }) {
  return (
    <div className={cn("flex items-center", className)}>
      <Skeleton className={bar} />
    </div>
  );
}

/**
 * Shaped like the header it stands in for, line for line (a one-line bio), so nothing moves when the header replaces
 * it. An invisible one keeps the header's room before the skeleton is due.
 */
function ProfileSkeleton({ visible }: { visible: boolean }) {
  return (
    <div
      role={visible ? "status" : undefined}
      aria-label={visible ? "Loading Profile" : undefined}
      aria-hidden={!visible || undefined}
      className={cn("flex flex-col gap-4 sm:flex-row sm:items-start", !visible && "invisible")}
    >
      <Skeleton className="size-24 shrink-0 rounded-full" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            {/* Display name, then Username; narrow enough to sit beside the button on the smallest phones. */}
            <SkeletonLine className="h-8" bar="h-6 w-40" />
            <SkeletonLine className="h-6" bar="h-4 w-24" />
          </div>
          {/* Follow, or Edit profile on your own. */}
          <Skeleton className="h-8 w-24" />
        </div>
        {/* Bio, then follower/following counts. */}
        <SkeletonLine className="h-6" bar="h-4 w-full max-w-sm" />
        <SkeletonLine className="h-5" bar="h-4 w-40" />
      </div>
    </div>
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
    <section className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <Avatar displayName={profile.displayName} src={profile.avatarUrl} className="size-24 text-3xl" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight break-words">{profile.displayName}</h1>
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
  );
}
