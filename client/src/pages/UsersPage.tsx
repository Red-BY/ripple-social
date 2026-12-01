import { cn } from "cn";
import { Search, UsersRound } from "lucide-react";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { FollowButton } from "@/components/FollowButton";
import { Page } from "@/components/Page";
import { EmptyState, ErrorState, UserListSkeleton } from "@/components/states";
import { UserRow } from "@/components/UserRow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usersQuery, usersQueryKey } from "@/lib/remembered";
import { useArrivalStaleTime } from "@/lib/use-arrival-stale-time";
import { useLoadingDisplay } from "@/lib/use-loading-display";
import type { UserSummary } from "@/lib/users";

/** Wait this long after the last keystroke before searching, so typing a Username sends one request. */
const SEARCH_DELAY_MS = 250;

/**
 * The Users index: every other registered User, searchable by Username, each with a Follow button. Each search's
 * results are remembered on their own, so coming back (with an empty search, as the search isn't kept in the address)
 * or searching again shows them at once and refreshes them quietly.
 */
export function UsersPage() {
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setSearch(input.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [input]);

  // A search that isn't remembered (or Try again on one that failed) keeps the last results that loaded on screen,
  // dimmed, until its own arrive: only the page's first load shows the skeleton, and only when it's slow. A preload
  // from the nav bar is the arrival's own load (ADR-0004).
  const staleTime = useArrivalStaleTime(usersQueryKey(search));
  const query = useInfiniteQuery({ ...usersQuery(search), staleTime, placeholderData: keepPreviousData });
  const { data, isPlaceholderData, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError, fetchNextPage, refetch } = query;
  const display = useLoadingDisplay(query.status === "pending");

  // The search the results on screen are for, which a dimmed empty result names until the new search's arrive.
  const [resultsFor, setResultsFor] = useState(search);
  if (data !== undefined && !isPlaceholderData && resultsFor !== search) setResultsFor(search);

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
      {(display !== "content" || query.status === "pending") && <UserListSkeleton visible={display !== "nothing"} />}
      {display === "content" && data === undefined && query.status === "error" && (
        <ErrorState message="Couldn't load Users." onRetry={() => void refetch()} />
      )}
      {display === "content" && data !== undefined && (
        <div
          aria-busy={isPlaceholderData}
          // Dimmed only when the new search is slow, so a quick one doesn't flicker; brightened again at once. A quiet
          // refresh of remembered results isn't dimmed.
          className={cn("flex flex-col gap-6 transition-opacity", isPlaceholderData && "opacity-50 delay-200")}
        >
          <UserResults users={data.pages.flatMap((page) => page.users)} resultsFor={resultsFor} />
          {isFetchNextPageError && !isFetching && (
            <p role="alert" className="text-sm text-destructive">
              Couldn't load more Users. Please try again.
            </p>
          )}
          {hasNextPage && (
            // Not while the results refresh (loading the next page would cancel the refresh, which may change it), nor
            // while they're the previous search's.
            <Button
              variant="outline"
              className="self-center"
              disabled={isFetching || isPlaceholderData}
              onClick={() => void fetchNextPage({ cancelRefetch: false })}
            >
              {isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          )}
        </div>
      )}
    </Page>
  );
}

/** The Users found, each with a Follow button, or what an empty result is for. */
function UserResults({ users, resultsFor }: { users: UserSummary[]; resultsFor: string }) {
  if (users.length === 0) {
    return (
      <EmptyState icon={resultsFor ? Search : UsersRound} title={resultsFor ? `No Users start with "${resultsFor}"` : "No other Users yet"}>
        {resultsFor ? "Check the spelling, or try fewer letters." : "When others join Ripple, they'll be listed here."}
      </EmptyState>
    );
  }
  return (
    <ul>
      {users.map((user) => (
        <UserRow key={user.username} user={user}>
          <FollowButton user={user} relationship={user.relationship} />
        </UserRow>
      ))}
    </ul>
  );
}
