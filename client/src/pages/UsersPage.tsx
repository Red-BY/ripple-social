import { cn } from "cn";
import { Search, UsersRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { FollowButton } from "@/components/FollowButton";
import { Page } from "@/components/Page";
import { EmptyState, ErrorState, UserListSkeleton } from "@/components/states";
import { UserRow } from "@/components/UserRow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Relationship } from "@/lib/follows";
import { cursorToLoadMore } from "@/lib/paged-list";
import { useLoadingDisplay } from "@/lib/use-loading-display";
import { fetchUsers } from "@/lib/users";
import { usePagedList } from "@/lib/use-paged-list";

/** Wait this long after the last keystroke before searching, so typing a Username sends one request. */
const SEARCH_DELAY_MS = 250;

/** The Users index: every other registered User, searchable by Username, each with a Follow button. */
export function UsersPage() {
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setSearch(input.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [input]);

  const fetchPage = useCallback(
    (cursor?: string) => fetchUsers(search, cursor).then(({ users, nextCursor }) => ({ items: users, nextCursor })),
    [search],
  );
  // A new search keeps the previous results on screen, dimmed, until its own arrive: only the first load (and Try
  // again on an error) shows the skeleton, and only when it's slow.
  const { state, loadMore, retry, changeItems } = usePagedList(fetchPage, { keepWhileRefreshing: true });
  const display = useLoadingDisplay(state.status === "loading");

  // The search the results on screen are for, which a dimmed empty result names until the new search's arrive. Not
  // in the render `search` changes in: the list only shows it refreshing from the next one.
  const [resultsFor, setResultsFor] = useState(search);
  const [renderedSearch, setRenderedSearch] = useState(search);
  const searchChanged = renderedSearch !== search;
  if (searchChanged) setRenderedSearch(search);
  const settled = state.status !== "loading" && !(state.status === "loaded" && state.refreshing);
  if (!searchChanged && settled && resultsFor !== search) setResultsFor(search);

  function setRelationship(username: string, relationship: Relationship) {
    changeItems((users) => users.map((user) => (user.username === username ? { ...user, relationship } : user)));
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
      {/* While loading, only the render React discards when the load starts is "content"; it shows the skeleton too. */}
      {(display !== "content" || state.status === "loading") && <UserListSkeleton visible={display !== "nothing"} />}
      {display === "content" && state.status === "error" && <ErrorState message="Couldn't load Users." onRetry={retry} />}
      {display === "content" && state.status === "loaded" && (
        <div
          aria-busy={state.refreshing}
          // Dimmed only when the new search is slow, so a quick one doesn't flicker; brightened again at once.
          className={cn("flex flex-col gap-6 transition-opacity", state.refreshing && "opacity-50 delay-200")}
        >
          {state.items.length === 0 ? (
            <EmptyState
              icon={resultsFor ? Search : UsersRound}
              title={resultsFor ? `No Users start with "${resultsFor}"` : "No other Users yet"}
            >
              {resultsFor ? "Check the spelling, or try fewer letters." : "When others join Ripple, they'll be listed here."}
            </EmptyState>
          ) : (
            <ul>
              {state.items.map((user) => (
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
            <Button variant="outline" className="self-center" disabled={cursorToLoadMore(state) === null} onClick={() => void loadMore()}>
              {state.loadingMore ? "Loading…" : "Load more"}
            </Button>
          )}
        </div>
      )}
    </Page>
  );
}
