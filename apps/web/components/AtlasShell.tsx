"use client";

import Link from "next/link";
import { Suspense, useCallback, useState } from "react";
import type { MapFocus } from "@/lib/map-focus";
import BottomSheet from "./BottomSheet";
import CategoryChips, { CategoryChipList } from "./CategoryChips";
import FilterCard from "./FilterCard";
import FilterPanel from "./FilterPanel";
import FiltersButton from "./FiltersButton";
import Logo from "./Logo";
import PlacesMap from "./PlacesMap";
import SearchBar, { SearchBarFallback } from "./SearchBar";

/**
 * Map-first layout (PRODUCT.md §9).
 *
 * The map fills the screen at every size; everything else floats over it.
 * Desktop: a card top-left (logo, search), with filters in a card below it
 * when open; the chip row (Filters, then categories) along the top; place
 * details in a card on the right. Mobile: floating search and chips, filters
 * and details in bottom sheets. Search and chips each render only once.
 */
export default function AtlasShell() {
  // One switch for both: the card shows on desktop, the sheet on mobile.
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Search results ask the map to move; each request is a new object.
  const [mapFocus, setMapFocus] = useState<MapFocus | null>(null);

  const closeFilters = useCallback(() => setFiltersOpen(false), []);

  return (
    <div className="relative h-dvh overflow-hidden bg-zinc-100 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50">
      <Suspense fallback={<main className="absolute inset-0 bg-zinc-100 dark:bg-zinc-950" />}>
        <PlacesMap focus={mapFocus} onFocusMap={setMapFocus} />
      </Suspense>

      {/* Mobile: the search. Desktop: the left column of cards. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 p-3 md:right-auto md:bottom-0 md:flex md:w-[24rem] md:flex-col md:gap-3">
        <header className="pointer-events-auto flex shrink-0 flex-col motion-safe:animate-card-in md:gap-3 md:rounded-2xl md:bg-white dark:md:bg-zinc-900 md:p-3 md:shadow-float md:ring-1 md:ring-black/5 dark:md:ring-white/10">
          <div className="hidden items-center justify-between gap-2 md:flex">
            <Link
              href="/"
              aria-label="BLR Atlas home"
              className="rounded-lg px-1 pt-0.5 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none"
            >
              <Logo />
            </Link>
            <nav aria-label="Pages" className="flex items-center text-sm font-medium">
              <Link href="/localities" className={NAV_LINK_CLASS}>
                Neighbourhoods
              </Link>
              <Link href="/about" className={NAV_LINK_CLASS}>
                About
              </Link>
            </nav>
          </div>
          <Suspense fallback={<SearchBarFallback />}>
            <SearchBar onFocusMap={setMapFocus} />
          </Suspense>
        </header>

        <FilterCard id={FILTER_CARD_ID} open={filtersOpen} onClose={closeFilters} className="hidden md:flex">
          <Suspense>
            <FilterPanel />
          </Suspense>
        </FilterCard>
      </div>

      {/* Filters stays pinned; the categories scroll beside it. */}
      <div className="absolute inset-x-0 top-16 z-10 flex items-center gap-2 px-3 motion-safe:animate-card-in motion-safe:[animation-delay:80ms] motion-safe:[animation-fill-mode:both] md:top-3 md:right-3 md:left-[24rem] md:px-0">
        <FiltersButton
          open={filtersOpen}
          onClick={() => setFiltersOpen((o) => !o)}
          controls={FILTER_CARD_ID}
        />
        <span aria-hidden="true" className="h-6 w-px shrink-0 bg-zinc-300 dark:bg-zinc-600" />
        <Suspense fallback={<CategoryChipList selected={[]} className="min-w-0 flex-1" />}>
          <CategoryChips className="min-w-0 flex-1" />
        </Suspense>
      </div>

      <BottomSheet open={filtersOpen} title="Filters" onClose={closeFilters} className="md:hidden">
        <Suspense>
          <FilterPanel />
        </Suspense>
      </BottomSheet>
    </div>
  );
}

const FILTER_CARD_ID = "filters-card";
const NAV_LINK_CLASS =
  "rounded-md px-2 py-1 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none";
