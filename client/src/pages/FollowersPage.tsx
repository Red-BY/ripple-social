import { UsersRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Page } from "@/components/Page";
import { EmptyState, ErrorState, UserListSkeleton } from "@/components/states";
import { UserRow } from "@/components/UserRow";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { fetchFollowers, removeFollower } from "@/lib/follows";
import { profilePath } from "@/lib/profiles";
import type { UserLabel } from "@/lib/users";
import { useRetry } from "@/lib/use-retry";

type State =
  | { status: "loading" }
  | { status: "error"; message: string; notFound: boolean }
  | { status: "loaded"; users: UserLabel[]; nextCursor: string | null; loadingMore: boolean; moreFailed: boolean };

/** A User's followers, most recent first; on their own list, the signed-in User can remove a follower. */
export function FollowersPage() {
  const { username = "" } = useParams();
  const { user } = useAuth();
  const isOwn = username.toLowerCase() === user?.username.toLowerCase();
  const [state, setState] = useState<State>({ status: "loading" });
  const { attempt, retry } = useRetry(() => setState({ status: "loading" }));

  useEffect(() => {
    let current = true;
    setState({ status: "loading" });
    fetchFollowers(username)
      .then(
        ({ users, nextCursor }) =>
          current && setState({ status: "loaded", users, nextCursor, loadingMore: false, moreFailed: false }),
      )
      .catch((error: unknown) => {
        if (!current) return;
        const notFound = error instanceof ApiError && error.status === 404;
        const message = notFound ? `There's no User called @${username}.` : "Couldn't load these followers.";
        setState({ status: "error", message, notFound });
      });
    return () => {
      current = false;
    };
  }, [username, attempt]);

  async function loadMore() {
    if (state.status !== "loaded" || !state.nextCursor) return;
    setState({ ...state, loadingMore: true, moreFailed: false });
    try {
      const page = await fetchFollowers(username, state.nextCursor);
      setState((previous) =>
        previous.status === "loaded"
          ? { ...previous, users: [...previous.users, ...page.users], nextCursor: page.nextCursor, loadingMore: false }
          : previous,
      );
    } catch (error) {
      console.error(error);
      setState((previous) => (previous.status === "loaded" ? { ...previous, loadingMore: false, moreFailed: true } : previous));
    }
  }

  function dropFollower(follower: string) {
    setState((previous) =>
      previous.status === "loaded"
        ? { ...previous, users: previous.users.filter((user) => user.username !== follower) }
        : previous,
    );
  }

  return (
    <Page
      title={isOwn ? "Your followers" : "Followers"}
      subtitle={
        <Link to={profilePath(username)} className="w-fit text-sm text-muted-foreground hover:underline">
          Back to @{username}
        </Link>
      }
    >
      {state.status === "loading" && <UserListSkeleton />}
      {state.status === "error" && <ErrorState message={state.message} onRetry={state.notFound ? undefined : retry} />}
      {state.status === "loaded" && (
        <>
          {state.users.length === 0 ? (
            <EmptyState icon={UsersRound} title={isOwn ? "No one follows you yet" : `No one follows @${username} yet`}>
              {isOwn ? "Post something worth following, and people will find you." : null}
            </EmptyState>
          ) : (
            <ul>
              {state.users.map((follower) => (
                <UserRow key={follower.username} user={follower}>
                  {isOwn && (
                    <RemoveFollowerButton username={follower.username} onRemoved={() => dropFollower(follower.username)} />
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
