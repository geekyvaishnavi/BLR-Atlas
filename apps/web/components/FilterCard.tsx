"use client";

import { useId, type ReactNode } from "react";
import Icon from "./Icon";

type FilterCardProps = {
  id?: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
};

/**
 * Filters in a floating card under the search (desktop). Opened from the
 * Filters chip; renders nothing while closed. Mobile uses <BottomSheet>.
 */
export default function FilterCard({ id, open, onClose, children, className = "" }: FilterCardProps) {
  const titleId = useId();
  if (!open) return null;
  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className={`pointer-events-auto min-h-0 flex-col overflow-hidden rounded-2xl bg-white dark:bg-zinc-900 shadow-float ring-1 ring-black/5 dark:ring-white/10 motion-safe:animate-card-in ${className}`}
    >
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <h2 id={titleId} className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Filters
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close filters"
          className="-mr-1.5 rounded-full p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none"
        >
          <Icon name="close" className="size-5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{children}</div>
    </section>
  );
}
