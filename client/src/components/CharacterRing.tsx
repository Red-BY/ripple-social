import { cn } from "cn";
import { characterRing, type CharacterRingTone } from "./character-ring";

const RING_COLOR: Record<CharacterRingTone, string> = {
  empty: "stroke-primary opacity-0",
  normal: "stroke-primary",
  near: "stroke-amber-500",
  over: "stroke-destructive",
};

const COUNT_COLOR: Partial<Record<CharacterRingTone, string>> = {
  near: "text-amber-600 dark:text-amber-400",
  over: "text-destructive",
};

type CharacterRingProps = {
  text: string;
  max: number;
  className?: string;
};

/** A ring that fills as text nears its character limit: yellow near it, red past it, with the characters left beside it then. */
export function CharacterRing({ text, max, className }: CharacterRingProps) {
  const { tone, filled, countLabel, spokenLabel } = characterRing(text, max);
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      {countLabel !== null && (
        <span aria-hidden className={cn("text-xs tabular-nums", COUNT_COLOR[tone])}>
          {countLabel}
        </span>
      )}
      <svg viewBox="0 0 20 20" className="size-5 -rotate-90" aria-hidden>
        <circle cx="10" cy="10" r="8" fill="none" strokeWidth="2.5" className="stroke-muted" />
        <circle
          cx="10"
          cy="10"
          r="8"
          fill="none"
          strokeWidth="2.5"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray="100 100"
          strokeDashoffset={100 - filled * 100}
          className={cn(
            "transition-[stroke-dashoffset,stroke] duration-200 ease-out motion-reduce:transition-none",
            RING_COLOR[tone],
          )}
        />
      </svg>
      <span className="sr-only" aria-live="polite">
        {spokenLabel ?? ""}
      </span>
    </span>
  );
}
