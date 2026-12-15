"use client";

import { useAvailableFilters } from "./use-available-filters";
import { effectiveFilters, useFilters } from "./use-filters";
import { useSelectedCategories } from "./use-selected-categories";

type Applied = ReturnType<typeof effectiveFilters>;

/** How many filters are on: each amenity and cuisine counts once. */
export function countActiveFilters(applied: Applied): number {
  return (
    (applied.locality ? 1 : 0) +
    (applied.withinKm ? 1 : 0) +
    applied.amenities.length +
    applied.cuisines.length +
    (applied.openNow ? 1 : 0)
  );
}

/** Active filter count for badges. Needs a <Suspense> parent (reads the URL). */
export function useActiveFilterCount(): number {
  const { selected } = useSelectedCategories();
  const { filters } = useFilters();
  const { available, localities } = useAvailableFilters(selected);
  return countActiveFilters(effectiveFilters(filters, available, localities));
}
