import { cn } from "cn";
import { characterRing, type CharacterRingTone } from "./character-ring";

const RING_COLOR: Record<CharacterRingTone, string> = {
  empty: "stroke-primary opacity-0",
  normal: "stroke-primary",
  near: "stroke-amber-500",
  over: "stroke-destructive",
};

/** The ring's outer size in px, small and grown (the Post button's height). Keep in step with the size-6 / size-8 classes. */
const SMALL_PX = 24;
const GROWN_PX = 32;

/** The SVG's drawing square, in its own units; it's scaled to the ring's size. */
const VIEWBOX = 20;

/** How thick the ring's line is, in px, at either size. */
const STROKE_PX = 1.75;

type CharacterRingProps = {
  text: string;
  max: number;
  className?: string;
};

/**
 * A ring that fills as text nears its character limit. Near it, the ring grows, turns yellow, and shows the characters
 * left inside; past it, red with a negative count. It always takes the grown size, so growing doesn't move anything.
 */
export function CharacterRing({ text, max, className }: CharacterRingProps) {
  const { tone, filled, countLabel, spokenLabel } = characterRing(text, max);
  const grown = countLabel !== null;
  // The SVG scales with the ring, so the stroke is set in drawing units that come out at STROKE_PX on screen at
  // either size, and the circle sits just inside the square so the ring's outer edge is its full size.
  const strokeWidth = (STROKE_PX * VIEWBOX) / (grown ? GROWN_PX : SMALL_PX);
  const circle = { cx: VIEWBOX / 2, cy: VIEWBOX / 2, r: (VIEWBOX - strokeWidth) / 2, style: { strokeWidth }, fill: "none" };
  const strokeTransition =
    "transition-[stroke-dashoffset,stroke,stroke-width] duration-200 ease-out motion-reduce:transition-none";
  return (
    <span className={cn("inline-flex size-8 items-center justify-center", className)}>
      <span
        className={cn(
          "relative inline-flex items-center justify-center transition-[width,height] duration-200 ease-out motion-reduce:transition-none",
          grown ? "size-8" : "size-6",
        )}
      >
        <svg viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`} className="absolute inset-0 size-full -rotate-90" aria-hidden>
          <circle {...circle} className={cn("stroke-muted", strokeTransition)} />
          <circle
            {...circle}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="100 100"
            strokeDashoffset={100 - filled * 100}
            className={cn(
              strokeTransition,
              RING_COLOR[tone],
            )}
          />
        </svg>
        {countLabel !== null && (
          // Centred on the digits themselves: trimmed to their height, and proportional so a narrow "1" isn't padded
          // to a "0"'s width (which would make "10" look off-centre).
          <span
            aria-hidden
            className={cn(
              "relative font-medium proportional-nums leading-none [text-box:trim-both_cap_alphabetic]",
              // The app's small text size; only "−99+" steps down, to fit inside the ring.
              countLabel.length > 3 ? "text-[0.65rem]" : "text-xs",
              "text-muted-foreground",
            )}
          >
            {countLabel}
          </span>
        )}
      </span>
      <span className="sr-only" aria-live="polite">
        {spokenLabel ?? ""}
      </span>
    </span>
  );
}
