import type { LucideIcon } from "lucide-react";
import { AlertCircle, Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  /** Buttons or links pointing somewhere useful. */
  action?: ReactNode;
};

/** A friendly note where a list has nothing in it yet, ideally pointing somewhere that does. */
export function EmptyState({ icon: Icon, title, children, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon className="size-6" aria-hidden />
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <p className="font-semibold">{title}</p>
        {children && <p className="text-sm text-muted-foreground">{children}</p>}
      </div>
      {action && <div className="mt-1 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/** Something failed to load; Retry, when given, tries again. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-8 text-center"
    >
      <AlertCircle className="size-6 text-destructive" aria-hidden />
      <p className="text-sm">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/** A small spinner, e.g. while the next page loads. */
export function Spinner({ label = "Loading", className }: { label?: string; className?: string }) {
  return (
    <span role="status" className={className}>
      <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Placeholders shaped like Post cards. */
export function PostListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading Posts" className="flex flex-col">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex gap-3 border-b py-4 last:border-b-0">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2 pt-1">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
            {index === 0 && <Skeleton className="mt-1 aspect-video w-full" />}
          </div>
        </div>
      ))}
    </div>
  );
}

/** How many User-shaped rows stand in for a list of Users while it loads: roughly a screen's worth. */
const USER_LIST_SKELETON_COUNT = 8;

/**
 * Placeholders shaped like rows of Users. An invisible one (`visible` false) keeps their room before the skeleton is
 * due, so nothing moves when it appears.
 */
export function UserListSkeleton({ count = USER_LIST_SKELETON_COUNT, visible = true }: { count?: number; visible?: boolean }) {
  if (!visible) {
    return (
      <div className="invisible" aria-hidden>
        <UserListSkeleton count={count} />
      </div>
    );
  }
  return (
    <div role="status" aria-label="Loading Users" className="flex flex-col">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex items-center gap-3 border-b py-3 last:border-b-0">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-20" />
          </div>
          <Skeleton className="h-8 w-24" />
        </div>
      ))}
    </div>
  );
}

/** Placeholders shaped like Comments. */
export function CommentListSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading Comments" className="flex flex-col gap-4">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      ))}
    </div>
  );
}

/** Shown while the session is checked, before any page can render. */
export function FullPageSpinner() {
  return (
    <div className="flex min-h-svh items-center justify-center">
      <Spinner label="Loading Ripple" />
    </div>
  );
}
