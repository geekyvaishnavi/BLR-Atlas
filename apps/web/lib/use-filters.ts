"use client";

import { useCallback, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import type { AvailableFilters, LocalitySummary } from "./api/types";
import { parseList, replaceSearchParams, setOrDelete } from "./url-state";

/** Distance choices in km for "within … of the map centre / your location". */
export const DISTANCE_STEPS_KM = [0.5, 1, 2, 5, 10] as const;

/** Used when you pick "My location" before choosing a distance. */
const DEFAULT_NEAR_ME_KM = 2;

/** What the distance is measured from. Your coordinates are never put in the URL. */
export type DistanceFrom = "centre" | "me";

export type Filters = {
  locality: string | null;
  /** km from `distanceFrom`, or null for any distance. */
  withinKm: number | null;
  distanceFrom: DistanceFrom;
  amenities: string[];
  cuisines: string[];
  /** Only places open now, by their opening hours (most places have none). */
  openNow: boolean;
};

const PARAMS = {
  locality: "locality",
  within: "within",
  from: "from",
  amenities: "amenities",
  cuisine: "cuisine",
  open: "open",
};

function parseWithin(value: string | null): number | null {
  const km = Number(value);
  return (DISTANCE_STEPS_KM as readonly number[]).includes(km) ? km : null;
}

/**
 * Filter state in the URL (?locality=&within=&from=me&amenities=&cuisine=&open=now), so a link
 * reproduces the view. Must be used inside a <Suspense> boundary.
 */
export function useFilters() {
  const searchParams = useSearchParams();

  const filters = useMemo<Filters>(
    () => ({
      locality: searchParams.get(PARAMS.locality) || null,
      withinKm: parseWithin(searchParams.get(PARAMS.within)),
      distanceFrom: searchParams.get(PARAMS.from) === "me" ? "me" : "centre",
      amenities: parseList(searchParams.get(PARAMS.amenities)),
      cuisines: parseList(searchParams.get(PARAMS.cuisine)),
      openNow: searchParams.get(PARAMS.open) === "now",
    }),
    [searchParams],
  );

  const update = useCallback((changes: Partial<Filters>) => {
    replaceSearchParams((params) => {
      if ("locality" in changes) setOrDelete(params, PARAMS.locality, changes.locality ?? null);
      if ("withinKm" in changes)
        setOrDelete(params, PARAMS.within, changes.withinKm ? String(changes.withinKm) : null);
      if ("distanceFrom" in changes)
        setOrDelete(params, PARAMS.from, changes.distanceFrom === "me" ? "me" : null);
      if ("amenities" in changes)
        setOrDelete(params, PARAMS.amenities, changes.amenities?.join(",") || null);
      if ("cuisines" in changes)
        setOrDelete(params, PARAMS.cuisine, changes.cuisines?.join(",") || null);
      if ("openNow" in changes) setOrDelete(params, PARAMS.open, changes.openNow ? "now" : null);
    });
  }, []);

  const toggleIn = (list: string[], value: string) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  return {
    filters,
    activeCount:
      (filters.locality ? 1 : 0) +
      (filters.withinKm ? 1 : 0) +
      filters.amenities.length +
      filters.cuisines.length +
      (filters.openNow ? 1 : 0),
    setLocality: (locality: string | null) => update({ locality }),
    setWithinKm: (withinKm: number | null) => update({ withinKm }),
    /** Switching to "me" with no distance set picks a sensible one, so it does something. */
    setDistanceFrom: (distanceFrom: DistanceFrom) =>
      update(
        distanceFrom === "me" && !filters.withinKm
          ? { distanceFrom, withinKm: DEFAULT_NEAR_ME_KM }
          : { distanceFrom },
      ),
    toggleAmenity: (key: string) => update({ amenities: toggleIn(filters.amenities, key) }),
    toggleCuisine: (value: string) => update({ cuisines: toggleIn(filters.cuisines, value) }),
    update,
    setOpenNow: (openNow: boolean) => update({ openNow }),
    clear: () =>
      update({
        locality: null,
        withinKm: null,
        distanceFrom: "centre",
        amenities: [],
        cuisines: [],
        openNow: false,
      }),
  };
}

/**
 * The filters that actually apply. A filter left in the URL that the current
 * categories don't offer (say Wi-Fi after switching to Parks) is ignored, so
 * it can't hide places without a visible control. Until the available
 * filters have loaded, the URL is used as-is.
 */
export function effectiveFilters(
  filters: Filters,
  available: AvailableFilters | null,
  localities: LocalitySummary[] | null,
): Filters {
  const offered = available ? new Set(available.filters.map((f) => f.key)) : null;
  return {
    withinKm: filters.withinKm,
    distanceFrom: filters.distanceFrom,
    openNow: filters.openNow,
    amenities: offered ? filters.amenities.filter((key) => offered.has(key)) : filters.amenities,
    cuisines: available && available.cuisines.length === 0 ? [] : filters.cuisines,
    locality:
      localities && !localities.some((l) => l.slug === filters.locality) ? null : filters.locality,
  };
}
