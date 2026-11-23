import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Avatar } from "@/components/Avatar";
import { FollowButton } from "@/components/FollowButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Relationship } from "@/lib/follows";
import { profilePath } from "@/lib/profiles";
import { fetchUsers, type UserSummary } from "@/lib/users";

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "loaded"; users: UserSummary[]; nextCursor: string | null; loadingMore: boolean; moreFailed: boolean };

/** Wait this long after the last keystroke before searching, so typing a Username sends one request. */
const SEARCH_DELAY_MS = 250;

/** The Users index: every other registered User, searchable by Username, each with a Follow button. */
export function UsersPage() {
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    const timer = setTimeout(() => setSearch(input.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [input]);

  useEffect(() => {
    let current = true;
    setState({ status: "loading" });
    fetchUsers(search)
      .then(
        ({ users, nextCursor }) =>
          current && setState({ status: "loaded", users, nextCursor, loadingMore: false, moreFailed: false }),
      )
      .catch((error: unknown) => {
        console.error(error);
        if (current) setState({ status: "error" });
      });
    return () => {
      current = false;
    };
  }, [search]);

  async function loadMore() {
    if (state.status !== "loaded" || !state.nextCursor) return;
    setState({ ...state, loadingMore: true, moreFailed: false });
    try {
      const page = await fetchUsers(search, state.nextCursor);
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

  function setRelationship(username: string, relationship: Relationship) {
    setState((previous) =>
      previous.status === "loaded"
        ? { ...previous, users: previous.users.map((user) => (user.username === username ? { ...user, relationship } : user)) }
        : previous,
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <h1 className="text-2xl font-semibold">Users</h1>
      <Input
        type="search"
        aria-label="Search by Username"
        placeholder="Search by Username"
        value={input}
        onChange={(event) => setInput(event.target.value)}
      />
      {state.status === "loading" && <p className="text-muted-foreground">Loading…</p>}
      {state.status === "error" && <p role="alert">Couldn't load Users. Please try again.</p>}
      {state.status === "loaded" && (
        <>
          {state.users.length === 0 ? (
            <p className="text-muted-foreground">{search ? `No Users start with "${search}".` : "No other Users yet."}</p>
          ) : (
            <ul>
              {state.users.map((user) => (
                <li key={user.username} className="flex items-center gap-3 border-b py-3 last:border-b-0">
                  <Link to={profilePath(user.username)} className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar displayName={user.displayName} src={user.avatarUrl} />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{user.displayName}</span>
                      <span className="block truncate text-sm text-muted-foreground">@{user.username}</span>
                    </span>
                  </Link>
                  <FollowButton
                    username={user.username}
                    relationship={user.relationship}
                    onChange={(relationship) => setRelationship(user.username, relationship)}
                  />
                </li>
              ))}
            </ul>
          )}
          {state.moreFailed && (
            <p role="alert" className="text-sm text-destructive">
              Couldn't load more Users. Please try again.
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
