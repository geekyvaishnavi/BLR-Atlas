"use client";

import type { ReactNode } from "react";
import Icon from "./Icon";

type FilterSidebarProps = {
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  className?: string;
};

/** Collapsible left sidebar (desktop). Collapses to a slim rail with an expand button. */
export default function FilterSidebar({ open, onToggle, children, className = "" }: FilterSidebarProps) {
  return (
    <aside
      aria-label="Filters"
      className={`flex shrink-0 flex-col border-r border-zinc-200 bg-white transition-[width] duration-200 ease-out ${
        open ? "w-72" : "w-12"
      } ${className}`}
    >
      <div className={`flex items-center py-3 ${open ? "justify-between px-4" : "justify-center"}`}>
        {open && <h2 className="text-sm font-semibold text-zinc-900">Filters</h2>}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls="filter-sidebar-content"
          aria-label={open ? "Collapse filters" : "Expand filters"}
          className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
        >
          <Icon name={open ? "chevronLeft" : "filters"} className="size-5" />
        </button>
      </div>
      <div id="filter-sidebar-content" hidden={!open} className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {children}
      </div>
    </aside>
  );
}
