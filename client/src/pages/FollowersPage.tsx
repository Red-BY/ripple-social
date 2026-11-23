import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "@/auth/AuthProvider";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { fetchFollowers, removeFollower } from "@/lib/follows";
import { profilePath } from "@/lib/profiles";
import type { UserLabel } from "@/lib/users";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; users: UserLabel[]; nextCursor: string | null; loadingMore: boolean; moreFailed: boolean };

/** A User's followers, most recent first; on their own list, the signed-in User can remove a follower. */
export function FollowersPage() {
  const { username = "" } = useParams();
  const { user } = useAuth();
  const isOwn = username.toLowerCase() === user?.username.toLowerCase();
  const [state, setState] = useState<State>({ status: "loading" });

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
        const message =
          error instanceof ApiError && error.status === 404
            ? `There's no User called @${username}.`
            : "Couldn't load these followers. Please try again.";
        setState({ status: "error", message });
      });
    return () => {
      current = false;
    };
  }, [username]);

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
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <div>
        <h1 className="text-2xl font-semibold">{isOwn ? "Your followers" : "Followers"}</h1>
        <Link to={profilePath(username)} className="text-sm text-muted-foreground hover:underline">
          Back to @{username}
        </Link>
      </div>
      {state.status === "loading" && <p className="text-muted-foreground">Loading…</p>}
      {state.status === "error" && <p role="alert">{state.message}</p>}
      {state.status === "loaded" && (
        <>
          {state.users.length === 0 ? (
            <p className="text-muted-foreground">{isOwn ? "No one follows you yet." : `No one follows @${username} yet.`}</p>
          ) : (
            <ul>
              {state.users.map((follower) => (
                <li key={follower.username} className="flex items-center gap-3 border-b py-3 last:border-b-0">
                  <Link to={profilePath(follower.username)} className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar displayName={follower.displayName} src={follower.avatarUrl} />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{follower.displayName}</span>
                      <span className="block truncate text-sm text-muted-foreground">@{follower.username}</span>
                    </span>
                  </Link>
                  {isOwn && (
                    <RemoveFollowerButton username={follower.username} onRemoved={() => dropFollower(follower.username)} />
                  )}
                </li>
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
    </main>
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
