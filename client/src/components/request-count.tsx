import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "react-router";
import { fetchIncomingRequestCount } from "@/lib/follows";

type RequestCountValue = {
  /** Pending incoming Follow Requests; 0 until first loaded. */
  count: number;
  /** Re-read the count, e.g. after accepting or declining a request. */
  refreshRequestCount: () => void;
};

const RequestCountContext = createContext<RequestCountValue | null>(null);

/** Keeps the signed-in User's pending incoming Follow Request count, re-read on every page change. */
export function RequestCountProvider({ children }: { children: ReactNode }) {
  const [count, setCount] = useState(0);
  const { pathname } = useLocation();

  const refreshRequestCount = useCallback(() => {
    fetchIncomingRequestCount()
      .then(setCount)
      .catch((error: unknown) => console.error(error));
  }, []);

  useEffect(refreshRequestCount, [pathname, refreshRequestCount]);

  const value = useMemo(() => ({ count, refreshRequestCount }), [count, refreshRequestCount]);
  return <RequestCountContext value={value}>{children}</RequestCountContext>;
}

/** The pending incoming Follow Request count, from the nearest RequestCountProvider. */
export function useRequestCount(): RequestCountValue {
  const context = useContext(RequestCountContext);
  if (!context) throw new Error("useRequestCount must be used inside <RequestCountProvider>");
  return context;
}
