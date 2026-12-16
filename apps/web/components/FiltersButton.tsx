"use client";

import { Suspense } from "react";
import { useActiveFilterCount } from "@/lib/use-active-filter-count";
import { useFilters } from "@/lib/use-filters";
import FilterCountBadge from "./FilterCountBadge";
import Icon from "./Icon";

type FiltersButtonProps = {
  open: boolean;
  onClick: () => void;
  /** Id of the filters panel it opens. */
  controls?: string;
};

const FOCUS = "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-400 dark:focus-visible:ring-zinc-500 focus-visible:outline-none";

/**
 * "Filters" chip, pinned at the start of the chip row. Shows how many are on,
 * and then an × that clears them without opening the panel.
 */
export default function FiltersButton({ open, onClick, controls }: FiltersButtonProps) {
  const tone = open ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900" : "bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200";
  return (
    <div
      className={`flex h-9 shrink-0 overflow-hidden rounded-full shadow-float dark:ring-1 dark:ring-white/10 transition-[transform,background-color,color] has-[button:active]:scale-95 ${tone}`}
    >
      <button
        type="button"
        onClick={onClick}
        aria-expanded={open}
        aria-controls={controls}
        className={`flex items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors ${
          open ? "hover:bg-zinc-700 dark:hover:bg-zinc-300" : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
        } ${FOCUS}`}
      >
        <Icon name="filters" className="size-4" />
        Filters
        <Suspense>
          <FilterCountBadge tone={open ? "light" : "dark"} />
        </Suspense>
      </button>
      <Suspense>
        <ClearFiltersButton dark={open} />
      </Suspense>
    </div>
  );
}

/** The ×, only while a filter is on. Reads the URL, so it needs a <Suspense> parent. */
function ClearFiltersButton({ dark }: { dark: boolean }) {
  const count = useActiveFilterCount();
  const { clear } = useFilters();
  if (count === 0) return null;
  return (
    <button
      type="button"
      onClick={clear}
      aria-label={`Clear ${count} ${count === 1 ? "filter" : "filters"}`}
      title="Clear filters"
      className={`-ml-1.5 flex w-8 items-center justify-center rounded-full transition-colors ${
        dark ? "text-zinc-300 dark:text-zinc-600 hover:bg-zinc-700 dark:hover:bg-zinc-300 hover:text-white dark:hover:text-zinc-900" : "text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-50"
      } ${FOCUS}`}
    >
      <Icon name="close" className="size-4" />
    </button>
  );
}
