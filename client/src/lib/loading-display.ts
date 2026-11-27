/**
 * When a loading view (a Feed, say) shows its skeleton. A quick load goes straight from nothing to its content, with
 * no skeleton flashing for a frame; a slow one shows its skeleton long enough that it doesn't flicker on and off.
 */

/** How long a load runs before its skeleton appears, in ms. */
export const SKELETON_DELAY = 200;

/** How long a skeleton that has appeared stays up at least, in ms. */
export const SKELETON_MIN_SHOWN = 300;

/** When a load started and when it finished (null while it's still loading), in ms on one clock. */
export type LoadTiming = { startedAt: number; finishedAt: number | null };

/** What a loading view shows now, and until when it shows it (null: until the load moves on). */
export type LoadingDisplay = { show: "nothing" | "skeleton" | "content"; until: number | null };

/**
 * What a view whose load is timed by `timing` shows at `now`: nothing for the first SKELETON_DELAY, then its skeleton,
 * which, once it has appeared, stays for at least SKELETON_MIN_SHOWN before the content replaces it. Content arriving within
 * SKELETON_DELAY is shown at once, with no skeleton at all. The content is whatever the load ends in, an error included.
 */
export function loadingDisplay({ startedAt, finishedAt }: LoadTiming, now: number): LoadingDisplay {
  const skeletonAt = startedAt + SKELETON_DELAY;
  if (finishedAt !== null && finishedAt < skeletonAt) return { show: "content", until: null };
  if (now < skeletonAt) return { show: "nothing", until: skeletonAt };
  if (finishedAt === null) return { show: "skeleton", until: null };
  const contentAt = Math.max(finishedAt, skeletonAt + SKELETON_MIN_SHOWN);
  return now < contentAt ? { show: "skeleton", until: contentAt } : { show: "content", until: null };
}
