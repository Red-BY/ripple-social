import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { cn } from "cn";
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
import { rememberedLoadStatus } from "@/lib/page-reveal";
import { followersPath, type Profile } from "@/lib/profiles";
import { profilePostsQuery, profilePostsQueryKey, profileQuery, profileQueryKey } from "@/lib/remembered";
import { useArrivalStaleTime } from "@/lib/use-arrival-stale-time";
import { usePageReveal } from "@/lib/use-page-reveal";

/**
 * A User's Profile and their Posts, fetched in parallel and revealed together. Both are remembered for the session:
 * coming back shows the header and every loaded page of Posts at once, and refreshes them quietly.
 */
export function ProfilePage() {
  const { username = "" } = useParams();
  // Each Profile starts afresh, so moving straight to a remembered one shows it at once, even from a skeleton still
  // within its shortest showing, and to one that isn't remembered reveals it as a first load does.
  return <ProfileView key={username} username={username} />;
}

function ProfileView({ username }: { username: string }) {
  const { user } = useAuth();
  // The first page of Posts loads alongside the Profile rather than after it. A preload of either that's still running
  // or just finished is this arrival's load, so it isn't refreshed again.
  const profileStaleTime = useArrivalStaleTime(profileQueryKey(username));
  const postsStaleTime = useArrivalStaleTime(profilePostsQueryKey(username));
  const profile = useQuery({ ...profileQuery(username), staleTime: profileStaleTime });
  const posts = useInfiniteQuery({ ...profilePostsQuery(username), staleTime: postsStaleTime });

  // Once revealed, Try again on the Posts' error reloads only the Posts, under the header.
  const { status, revealing, skeletonVisible } = usePageReveal(rememberedLoadStatus(profile), rememberedLoadStatus(posts));

  if (revealing && status === "mainError") {
    const notFound = profile.error instanceof ApiError && profile.error.status === 404;
    const retry = () => {
      void profile.refetch();
      void posts.refetch();
    };
    return (
      <Page className="gap-8">
        <ErrorState
          message={notFound ? `There's no User called @${username}.` : "Couldn't load this Profile."}
          onRetry={notFound ? undefined : retry}
        />
      </Page>
    );
  }
  const shown = revealing ? (profile.data ?? null) : null;
  const isOwn = shown !== null && shown.username === user?.username;
  return (
    <Page className="gap-8">
      {shown ? (
        <ProfileDetails profile={shown} isOwn={isOwn} />
      ) : (
        <ProfileSkeleton visible={skeletonVisible} />
      )}
      {/* Fixed text, so it's there from the start; only the Posts themselves wait for the reveal. */}
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Posts</h2>
        {shown ? (
          <ProfilePosts username={shown.username} isOwn={isOwn} query={posts} />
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

/** The Profile's header; Following or unfollowing from it changes every remembered copy, which it then shows. */
function ProfileDetails({ profile, isOwn }: { profile: Profile; isOwn: boolean }) {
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
            <FollowButton user={profile} relationship={profile.relationship} />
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
