import { useEffect, useReducer, useState } from "react";
import { type LoadingDisplay, type LoadTiming, loadingDisplay } from "./loading-display";

/**
 * What a view shows while `loading`: "nothing", its "skeleton", or its "content" (whatever the load ended in), timed
 * by `loadingDisplay`. Each time `loading` turns true a new load starts, timed from that render.
 */
export function useLoadingDisplay(loading: boolean): LoadingDisplay["show"] {
  // Null: no load has run since this mounted, so there's content to show.
  const [timing, setTiming] = useState<LoadTiming | null>(() =>
    loading ? { startedAt: performance.now(), finishedAt: null } : null,
  );
  // Time the load from the render `loading` changes in, not an effect after it, so a new load never paints the
  // previous content (or a stale error) for a frame.
  const [wasLoading, setWasLoading] = useState(loading);
  if (loading !== wasLoading) {
    setWasLoading(loading);
    const now = performance.now();
    setTiming(loading ? { startedAt: now, finishedAt: null } : timing && { ...timing, finishedAt: now });
  }

  // Re-render when what's shown is due to change. Each re-render arms a fresh timer, so one that fires a moment
  // early (timers aren't exact against performance.now) re-arms rather than leaving the display stuck.
  const [renders, rerender] = useReducer((count: number) => count + 1, 0);
  const display = timing ? loadingDisplay(timing, performance.now()) : { show: "content" as const, until: null };
  const { until } = display;
  useEffect(() => {
    if (until === null) return;
    const timer = setTimeout(rerender, Math.max(0, until - performance.now()));
    return () => clearTimeout(timer);
  }, [until, renders]);

  return display.show;
}
