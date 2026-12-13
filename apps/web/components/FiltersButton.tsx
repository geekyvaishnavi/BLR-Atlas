"use client";

import { Suspense } from "react";
import FilterCountBadge from "./FilterCountBadge";
import Icon from "./Icon";

type FiltersButtonProps = {
  open: boolean;
  onClick: () => void;
  /** Id of the filters panel it opens. */
  controls?: string;
};

/** "Filters" chip, pinned at the start of the chip row. Shows how many are on. */
export default function FiltersButton({ open, onClick, controls }: FiltersButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-controls={controls}
      className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium shadow-float transition-colors focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 focus-visible:outline-none ${
        open ? "bg-zinc-900 text-white" : "bg-white text-zinc-800 hover:bg-zinc-50"
      }`}
    >
      <Icon name="filters" className="size-4" />
      Filters
      <Suspense>
        <FilterCountBadge tone={open ? "light" : "dark"} />
      </Suspense>
    </button>
  );
}
