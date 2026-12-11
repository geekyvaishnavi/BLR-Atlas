"use client";

import Link from "next/link";
import { Suspense, useCallback, useState } from "react";
import type { MapFocus } from "@/lib/map-focus";
import BottomSheet from "./BottomSheet";
import CategoryChips, { CategoryChipList } from "./CategoryChips";
import FilterPanel from "./FilterPanel";
import FilterSidebar from "./FilterSidebar";
import Icon from "./Icon";
import PlacesMap from "./PlacesMap";
import SearchBar, { SearchBarFallback } from "./SearchBar";

/**
 * Map-first layout (PRODUCT.md §9).
 *
 * One component tree serves both breakpoints. The header is in normal flow on
 * desktop and floats over the full-screen map on mobile (< md / 768px), so
 * search and chips each render only once.
 */
export default function AtlasShell() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [filtersSheetOpen, setFiltersSheetOpen] = useState(false);
  // Search results ask the map to move; each request is a new object.
  const [mapFocus, setMapFocus] = useState<MapFocus | null>(null);

  const closeFiltersSheet = useCallback(() => setFiltersSheetOpen(false), []);

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-zinc-100 text-zinc-900">
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-2 p-3 md:pointer-events-auto md:static md:gap-3 md:border-b md:border-zinc-200 md:bg-white md:px-4 md:py-3">
        <div className="flex items-center gap-2 md:gap-6">
          <Link
            href="/"
            className="hidden shrink-0 items-center gap-1.5 text-lg font-semibold tracking-tight md:flex"
          >
            <Icon name="pin" className="size-5 text-zinc-900" />
            BLR Atlas
          </Link>
          <Suspense
            fallback={<SearchBarFallback className="pointer-events-auto min-w-0 flex-1 md:max-w-xl" />}
          >
            <SearchBar
              className="pointer-events-auto min-w-0 flex-1 md:max-w-xl"
              onFocusMap={setMapFocus}
            />
          </Suspense>
          <button
            type="button"
            onClick={() => setFiltersSheetOpen(true)}
            aria-label="Open filters"
            className="pointer-events-auto flex size-11 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 shadow-sm focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none md:hidden"
          >
            <Icon name="filters" className="size-5" />
          </button>
        </div>
        <Suspense fallback={<CategoryChipList selected={[]} className="pointer-events-auto" />}>
          <CategoryChips className="pointer-events-auto" />
        </Suspense>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <FilterSidebar
          open={sidebarOpen}
          onToggle={() => setSidebarOpen((o) => !o)}
          className="hidden md:flex"
        >
          <Suspense>
            <FilterPanel />
          </Suspense>
        </FilterSidebar>

        <Suspense fallback={<main className="relative min-w-0 flex-1 bg-zinc-100" />}>
          <PlacesMap focus={mapFocus} />
        </Suspense>
      </div>

      <BottomSheet
        open={filtersSheetOpen}
        title="Filters"
        onClose={closeFiltersSheet}
        className="md:hidden"
      >
        <Suspense>
          <FilterPanel />
        </Suspense>
      </BottomSheet>
    </div>
  );
}
