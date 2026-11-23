import { useCallback, useState } from "react";

/**
 * For a load that can fail: `attempt` goes in the loading effect's dependencies, and `retry`
 * runs `reset` (back to the loading state) then bumps it, so the effect fetches again.
 */
export function useRetry(reset: () => void): { attempt: number; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    reset();
    setAttempt((previous) => previous + 1);
  }, [reset]);
  return { attempt, retry };
}
