import { UsersRound } from "lucide-react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useParams } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Page } from "@/components/Page";
import { ProfileLink } from "@/components/PreloadLinks";
import { EmptyState, ErrorState, UserListSkeleton } from "@/components/states";
import { UserRow } from "@/components/UserRow";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { removeFollower } from "@/lib/follows";
import { followerRemoved, followersQuery } from "@/lib/remembered";
import { useLoadingDisplay } from "@/lib/use-loading-display";

/**
 * A User's followers, most recent first, remembered for the session: coming back shows them at once and refreshes them
 * quietly. On their own list, the signed-in User can remove a follower.
 */
export function FollowersPage() {
  const { username = "" } = useParams();
  // Each User's followers start afresh, so moving straight to a remembered list shows it at once, and one User's
  // followers never show under another's.
  return <FollowersView key={username} username={username} />;
}

function FollowersView({ username }: { username: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isOwn = username.toLowerCase() === user?.username.toLowerCase();
  const query = useInfiniteQuery(followersQuery(username));
  const { data, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError, fetchNextPage, refetch } = query;
  const notFound = query.error instanceof ApiError && query.error.status === 404;
  // The followers reveal once, under the title and link already on screen; the skeleton shows only when they're slow.
  // Remembered followers are content from the first frame.
  const display = useLoadingDisplay(query.status === "pending");
  const followers = data?.pages.flatMap((page) => page.users) ?? [];

  return (
    <Page
      title={isOwn ? "Your followers" : "Followers"}
      subtitle={
        <ProfileLink username={username} className="w-fit text-sm text-muted-foreground hover:underline">
          Back to @{username}
        </ProfileLink>
      }
    >
      {/* While loading, only the render React discards when the load starts is "content"; it shows the skeleton too. */}
      {(display !== "content" || query.status === "pending") && <UserListSkeleton visible={display !== "nothing"} />}
      {display === "content" && data === undefined && query.status === "error" && (
        <ErrorState
          message={notFound ? `There's no User called @${username}.` : "Couldn't load these followers."}
          onRetry={notFound ? undefined : () => void refetch()}
        />
      )}
      {display === "content" && data !== undefined && (
        <>
          {followers.length === 0 ? (
            <EmptyState icon={UsersRound} title={isOwn ? "No one follows you yet" : `No one follows @${username} yet`}>
              {isOwn ? "Post something worth following, and people will find you." : null}
            </EmptyState>
          ) : (
            <ul>
              {followers.map((follower) => (
                <UserRow key={follower.username} user={follower}>
                  {isOwn && (
                    <RemoveFollowerButton
                      username={follower.username}
                      onRemoved={() => followerRemoved(queryClient, { me: username, follower })}
                    />
                  )}
                </UserRow>
              ))}
            </ul>
          )}
          {isFetchNextPageError && !isFetching && (
            <p role="alert" className="text-sm text-destructive">
              Couldn't load more followers. Please try again.
            </p>
          )}
          {hasNextPage && (
            // Not while the followers refresh: loading the next page would cancel the refresh, which may change it.
            <Button
              variant="outline"
              className="self-center"
              disabled={isFetching}
              onClick={() => void fetchNextPage({ cancelRefetch: false })}
            >
              {isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          )}
        </>
      )}
    </Page>
  );
}

function RemoveFollowerButton({ username, onRemoved }: { username: string; onRemoved: () => void }) {
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    setBusy(true);
    try {
      await removeFollower(username);
      onRemoved();
    } catch (error) {
      // 404: they unfollowed, or were removed in another tab. Either way they no longer follow.
      if (error instanceof ApiError && error.status === 404) {
        onRemoved();
        return;
      }
      console.error(error);
      window.alert("Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  return (
    <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleClick()}>
      Remove
    </Button>
  );
}
