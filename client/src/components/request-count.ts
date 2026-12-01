import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useLocation } from "react-router";
import { requestCountQuery } from "@/lib/remembered";

/**
 * The signed-in User's pending incoming Follow Request count, for the navigation badge; 0 until first loaded. It's
 * remembered, so answering a Follow Request changes it at once, and re-read on every page change.
 */
export function useRequestCount(): number {
  const { data, refetch } = useQuery(requestCountQuery());
  const { pathname } = useLocation();
  // The first page's read is the query's own load; one already under way isn't started again.
  useEffect(() => {
    void refetch({ cancelRefetch: false });
  }, [pathname, refetch]);
  return data ?? 0;
}
