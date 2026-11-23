import { cn } from "cn";
import type { ComponentProps } from "react";

/** A pulsing placeholder the shape of content that is still loading. */
function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="skeleton" aria-hidden className={cn("animate-pulse rounded-md bg-muted", className)} {...props} />;
}

export { Skeleton };
