"use client";

import type { CSSProperties } from "react";
import { CATEGORIES, type CategoryId } from "@/lib/categories";
import { useSelectedCategories } from "@/lib/use-selected-categories";
import Icon from "./Icon";
import ScrollRow from "./ScrollRow";

type CategoryChipsProps = {
  className?: string;
};

/** Multi-select category chips, synced to `?categories=`. Needs a <Suspense> parent. */
export default function CategoryChips({ className }: CategoryChipsProps) {
  const { selected, toggle, clear } = useSelectedCategories();
  return <CategoryChipList selected={selected} onToggle={toggle} onClear={clear} className={className} />;
}

type CategoryChipListProps = {
  selected: readonly CategoryId[];
  onToggle?: (id: CategoryId) => void;
  onClear?: () => void;
  className?: string;
};

/** Presentational list; also used as the Suspense fallback before the URL is read. */
export function CategoryChipList({ selected, onToggle, onClear, className = "" }: CategoryChipListProps) {
  return (
    <ScrollRow role="group" aria-label="Categories" className={className}>
      {selected.length > 0 && onClear && (
        <button
          type="button"
          onClick={onClear}
          aria-label={`Clear ${selected.length} selected ${selected.length === 1 ? "category" : "categories"}`}
          className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-zinc-900 dark:bg-zinc-100 pr-3.5 pl-2.5 text-sm font-medium text-white dark:text-zinc-900 shadow-float transition active:scale-95 hover:bg-zinc-700 dark:hover:bg-zinc-300 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900 focus-visible:outline-none"
        >
          <Icon name="close" className="size-4" />
          Clear
        </button>
      )}
      {CATEGORIES.map((category) => {
        const isSelected = selected.includes(category.id);
        return (
          <button
            key={category.id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onToggle?.(category.id)}
            style={isSelected ? { backgroundColor: category.color } : undefined}
            className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium whitespace-nowrap shadow-float transition active:scale-95 dark:ring-1 dark:ring-white/10 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none ${
              isSelected ? "text-white hover:brightness-110" : "bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-50"
            }`}
          >
            <span
              className={isSelected ? undefined : "category-ink"}
              style={isSelected ? undefined : ({ "--cat": category.color } as CSSProperties)}
            >
              <Icon name={category.icon} className="size-4" />
            </span>
            {category.label}
          </button>
        );
      })}
    </ScrollRow>
  );
}
