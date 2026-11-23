import { cn } from "cn";
import type { ReactNode } from "react";

type PageProps = {
  /** The page's heading; omit when the content supplies its own. */
  title?: ReactNode;
  /** Shown under the title, e.g. a link back. */
  subtitle?: ReactNode;
  children: ReactNode;
  className?: string;
};

/** The column every signed-in page sits in: the same width, gutters, and spacing on every screen. */
export function Page({ title, subtitle, children, className }: PageProps) {
  return (
    <main className={cn("mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6 sm:py-8", className)}>
      {title && (
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {subtitle}
        </div>
      )}
      {children}
    </main>
  );
}
