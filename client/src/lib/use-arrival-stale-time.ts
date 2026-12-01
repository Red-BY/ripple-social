import { hashKey, type QueryKey, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { arrivalStaleTime, preloadOpened } from "./preload";

/**
 * The staleTime for the query at `queryKey` as the page showing it opens: a preload still running, or finished less
 * than PRELOAD_FRESH ago, is the arrival's own load and isn't refreshed again (`arrivalStaleTime`). Read once as the
 * page opens the key (again whenever the key changes, as a search does); from then on the query has been opened, so
 * coming back to it refreshes it as any return does.
 */
export function useArrivalStaleTime(queryKey: QueryKey): number {
  const client = useQueryClient();
  const hash = hashKey(queryKey);
  const [arrival, setArrival] = useState(() => ({ hash, staleTime: arrivalStaleTime(client, queryKey) }));
  let current = arrival;
  if (arrival.hash !== hash) {
    current = { hash, staleTime: arrivalStaleTime(client, queryKey) };
    setArrival(current);
  }
  useEffect(() => {
    preloadOpened(client, queryKey);
    // The key's hash says when it changes; the array itself is new on every render.
  }, [client, hash]);
  return current.staleTime;
}
