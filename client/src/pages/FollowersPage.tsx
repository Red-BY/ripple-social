import { UsersRound } from "lucide-react";
import { useCallback, useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Page } from "@/components/Page";
import { EmptyState, ErrorState, UserListSkeleton } from "@/components/states";
import { UserRow } from "@/components/UserRow";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { fetchFollowers, removeFollower } from "@/lib/follows";
import { profilePath } from "@/lib/profiles";
import { useLoadingDisplay } from "@/lib/use-loading-display";
import { usePagedList } from "@/lib/use-paged-list";

/** A User's followers, most recent first; on their own list, the signed-in User can remove a follower. */
export function FollowersPage() {
  const { username = "" } = useParams();
  const { user } = useAuth();
  const isOwn = username.toLowerCase() === user?.username.toLowerCase();
  const fetchPage = useCallback(
    (cursor?: string) => fetchFollowers(username, cursor).then(({ users, nextCursor }) => ({ items: users, nextCursor })),
    [username],
  );
  const { state, loadMore, retry, removeItem } = usePagedList(fetchPage);
  const notFound = state.status === "error" && state.error instanceof ApiError && state.error.status === 404;
  // The followers reveal once, under the title and link already on screen; the skeleton shows only when they're slow.
  const display = useLoadingDisplay(state.status === "loading");

  return (
    <Page
      title={isOwn ? "Your followers" : "Followers"}
      subtitle={
        <Link to={profilePath(username)} className="w-fit text-sm text-muted-foreground hover:underline">
          Back to @{username}
        </Link>
      }
    >
      {/* While loading, only the render React discards when the load starts is "content"; it shows the skeleton too. */}
      {(display !== "content" || state.status === "loading") && <UserListSkeleton visible={display !== "nothing"} />}
      {display === "content" && state.status === "error" && (
        <ErrorState
          message={notFound ? `There's no User called @${username}.` : "Couldn't load these followers."}
          onRetry={notFound ? undefined : retry}
        />
      )}
      {display === "content" && state.status === "loaded" && (
        <>
          {state.items.length === 0 ? (
            <EmptyState icon={UsersRound} title={isOwn ? "No one follows you yet" : `No one follows @${username} yet`}>
              {isOwn ? "Post something worth following, and people will find you." : null}
            </EmptyState>
          ) : (
            <ul>
              {state.items.map((follower) => (
                <UserRow key={follower.username} user={follower}>
                  {isOwn && (
                    <RemoveFollowerButton username={follower.username} onRemoved={() => removeItem(follower)} />
                  )}
                </UserRow>
              ))}
            </ul>
          )}
          {state.moreFailed && (
            <p role="alert" className="text-sm text-destructive">
              Couldn't load more followers. Please try again.
            </p>
          )}
          {state.nextCursor && (
            <Button variant="outline" className="self-center" disabled={state.loadingMore} onClick={() => void loadMore()}>
              {state.loadingMore ? "Loading…" : "Load more"}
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
