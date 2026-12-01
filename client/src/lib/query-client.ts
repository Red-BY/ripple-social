import { QueryCache, QueryClient } from "@tanstack/react-query";

/**
 * The store for remembered content (ADR-0004), set up to the product's rules rather than TanStack's defaults: what was
 * loaded stays for as long as the app is open, every return refreshes it, a failed load isn't retried (Try again is
 * the User's choice), and nothing refreshes on window focus or reconnect. Every failed load is logged, including a
 * quiet refresh that shows no error. Clear it whenever the session is lost.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({ onError: (error) => console.error(error) }),
    defaultOptions: {
      queries: {
        gcTime: Infinity,
        staleTime: 0,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        // Fetch even when the browser says it's offline, so a load fails (and shows Try again) rather than waiting.
        networkMode: "always",
      },
    },
  });
}
