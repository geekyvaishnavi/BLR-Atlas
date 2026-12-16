"use client";

import { useActiveFilterCount } from "@/lib/use-active-filter-count";

type FilterCountBadgeProps = {
  /** "light" for use on a dark background. */
  tone?: "dark" | "light";
  className?: string;
};

/**
 * How many filters are on, as a small pill; nothing when none are.
 * Needs a <Suspense> parent.
 */
export default function FilterCountBadge({ tone = "dark", className = "" }: FilterCountBadgeProps) {
  const count = useActiveFilterCount();
  if (count === 0) return null;
  return (
    <span
      // A new key per count replays the pop.
      key={count}
      className={`inline-flex h-5 min-w-5 motion-safe:animate-pop items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
        tone === "light" ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50" : "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
      } ${className}`}
    >
      {count}
      <span className="sr-only"> {count === 1 ? "filter" : "filters"} on</span>
    </span>
  );
}
