"use client";

import { CATEGORIES, type CategoryId } from "@/lib/categories";
import { useSelectedCategories } from "@/lib/use-selected-categories";
import Icon from "./Icon";

type CategoryChipsProps = {
  className?: string;
};

/** Multi-select category chips, synced to `?categories=`. Needs a <Suspense> parent. */
export default function CategoryChips({ className }: CategoryChipsProps) {
  const { selected, toggle } = useSelectedCategories();
  return <CategoryChipList selected={selected} onToggle={toggle} className={className} />;
}

type CategoryChipListProps = {
  selected: readonly CategoryId[];
  onToggle?: (id: CategoryId) => void;
  className?: string;
};

/** Presentational list; also used as the Suspense fallback before the URL is read. */
export function CategoryChipList({ selected, onToggle, className = "" }: CategoryChipListProps) {
  return (
    <div
      role="group"
      aria-label="Categories"
      className={`flex gap-2 overflow-x-auto [scrollbar-width:none] md:flex-wrap md:overflow-visible ${className}`}
    >
      {CATEGORIES.map((category) => {
        const isSelected = selected.includes(category.id);
        return (
          <button
            key={category.id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onToggle?.(category.id)}
            style={isSelected ? { backgroundColor: category.color, borderColor: category.color } : undefined}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium whitespace-nowrap shadow-sm transition-colors focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 focus-visible:outline-none md:shadow-none ${
              isSelected
                ? "text-white"
                : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50"
            }`}
          >
            <span style={isSelected ? undefined : { color: category.color }}>
              <Icon name={category.icon} className="size-4" />
            </span>
            {category.label}
          </button>
        );
      })}
    </div>
  );
}
