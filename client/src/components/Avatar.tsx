import { cn } from "cn";
import { initials } from "./initials";

type AvatarProps = {
  displayName: string;
  /** The uploaded avatar; without one, the display name's initials are shown. */
  src?: string | null;
  className?: string;
};

/** A User's round avatar, falling back to their initials when none is uploaded. */
export function Avatar({ displayName, src, className }: AvatarProps) {
  const base = "inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full";

  if (src) {
    return <img src={src} alt={displayName} className={cn(base, "object-cover", className)} />;
  }
  return (
    <span
      role="img"
      aria-label={displayName}
      className={cn(base, "bg-muted font-medium text-muted-foreground select-none", className)}
    >
      {initials(displayName)}
    </span>
  );
}
