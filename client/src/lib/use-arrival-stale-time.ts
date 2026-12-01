import { hashKey, type QueryKey, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { arrivalStaleTime, preloadOpened } from "./preload";

/**
 * The staleTime for the query at `queryKey` as the page showing it opens: a preload still running, or finished less
 * than PRELOAD_FRESH ago, is the arrival's own load and isn't refreshed again (`arrivalStaleTime`). Read once, as the
 * page opens; from then on the query has been opened, so coming back to it refreshes it as any return does.
 */
export function useArrivalStaleTime(queryKey: QueryKey): number {
  const client = useQueryClient();
  const [staleTime] = useState(() => arrivalStaleTime(client, queryKey));
  const hash = hashKey(queryKey);
  useEffect(() => {
    preloadOpened(client, queryKey);
    // The key's hash says when it changes; the array itself is new on every render.
  }, [client, hash]);
  return staleTime;
}
