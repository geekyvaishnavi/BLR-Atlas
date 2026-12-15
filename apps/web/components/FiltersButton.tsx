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

const FOCUS = "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-400 focus-visible:outline-none";

/**
 * "Filters" chip, pinned at the start of the chip row. Shows how many are on,
 * and then an × that clears them without opening the panel.
 */
export default function FiltersButton({ open, onClick, controls }: FiltersButtonProps) {
  const tone = open ? "bg-zinc-900 text-white" : "bg-white text-zinc-800";
  return (
    <div className={`flex h-9 shrink-0 overflow-hidden rounded-full shadow-float ${tone}`}>
      <button
        type="button"
        onClick={onClick}
        aria-expanded={open}
        aria-controls={controls}
        className={`flex items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors ${
          open ? "hover:bg-zinc-700" : "hover:bg-zinc-50"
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
        dark ? "text-zinc-300 hover:bg-zinc-700 hover:text-white" : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
      } ${FOCUS}`}
    >
      <Icon name="close" className="size-4" />
    </button>
  );
}
