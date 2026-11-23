import { Search, UsersRound } from "lucide-react";
import { useEffect, useState } from "react";
import { FollowButton } from "@/components/FollowButton";
import { Page } from "@/components/Page";
import { EmptyState, ErrorState, UserListSkeleton } from "@/components/states";
import { UserRow } from "@/components/UserRow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Relationship } from "@/lib/follows";
import { fetchUsers, type UserSummary } from "@/lib/users";
import { useRetry } from "@/lib/use-retry";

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
  const { attempt, retry } = useRetry(() => setState({ status: "loading" }));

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
  }, [search, attempt]);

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
    <Page title="Users">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          aria-label="Search by Username"
          placeholder="Search by Username"
          className="pl-9"
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
      </div>
      {state.status === "loading" && <UserListSkeleton />}
      {state.status === "error" && <ErrorState message="Couldn't load Users." onRetry={retry} />}
      {state.status === "loaded" && (
        <>
          {state.users.length === 0 ? (
            <EmptyState icon={search ? Search : UsersRound} title={search ? `No Users start with "${search}"` : "No other Users yet"}>
              {search ? "Check the spelling, or try fewer letters." : "When others join Ripple, they'll be listed here."}
            </EmptyState>
          ) : (
            <ul>
              {state.users.map((user) => (
                <UserRow key={user.username} user={user}>
                  <FollowButton
                    username={user.username}
                    relationship={user.relationship}
                    onChange={(relationship) => setRelationship(user.username, relationship)}
                  />
                </UserRow>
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
    </Page>
  );
}
