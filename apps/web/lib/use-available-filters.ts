"use client";

import { useEffect, useState } from "react";
import { fetchAvailableFilters, fetchLocalities } from "./api/client";
import type { AvailableFilters, LocalitySummary } from "./api/types";
import type { CategoryId } from "./categories";

const filterCache = new Map<string, AvailableFilters>();
let localitiesCache: LocalitySummary[] | null = null;

/**
 * Which filters have data for these categories (from /meta/filters), and the
 * localities. `null` while loading or if the API can't be reached: then no
 * filter controls are shown, rather than ones that might match nothing.
 */
export function useAvailableFilters(categories: readonly CategoryId[]) {
  const key = categories.join(",");
  const [fetched, setFetched] = useState<{ key: string; data: AvailableFilters } | null>(null);
  const [localities, setLocalities] = useState<LocalitySummary[] | null>(localitiesCache);

  useEffect(() => {
    if (filterCache.has(key)) return;
    const controller = new AbortController();
    const ids = key ? (key.split(",") as CategoryId[]) : [];
    fetchAvailableFilters(ids, controller.signal)
      .then((data) => {
        filterCache.set(key, data);
        setFetched({ key, data });
      })
      .catch(() => {
        // Leave filters hidden; the map's own status reports API problems.
      });
    return () => controller.abort();
  }, [key]);

  useEffect(() => {
    if (localitiesCache) return;
    const controller = new AbortController();
    fetchLocalities(controller.signal)
      .then((data) => {
        localitiesCache = data;
        setLocalities(data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const available = filterCache.get(key) ?? (fetched?.key === key ? fetched.data : null);
  return { available, localities };
}
