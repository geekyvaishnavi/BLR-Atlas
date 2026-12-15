"use client";

import { useEffect, useSyncExternalStore } from "react";
import { fetchAvailableFilters, fetchLocalities } from "./api/client";
import type { AvailableFilters, LocalitySummary } from "./api/types";
import type { CategoryId } from "./categories";

/*
 * Shared by every component that asks (the filter panel is mounted twice:
 * desktop card and mobile sheet), so each request is made once. Read through
 * useSyncExternalStore: while hydrating, React uses the server's view (nothing
 * loaded), so a part that hydrates after the data arrived still matches the
 * server HTML, then updates.
 */
const filterCache = new Map<string, AvailableFilters>();
let localitiesCache: LocalitySummary[] | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify() {
  for (const listener of listeners) listener();
}

const serverSnapshot = () => null;

/**
 * Which filters have data for these categories (from /meta/filters), and the
 * localities. `null` while loading or if the API can't be reached: then no
 * filter controls are shown, rather than ones that might match nothing.
 */
export function useAvailableFilters(categories: readonly CategoryId[]) {
  const key = categories.join(",");
  const available = useSyncExternalStore(subscribe, () => filterCache.get(key) ?? null, serverSnapshot);
  const localities = useSyncExternalStore(subscribe, () => localitiesCache, serverSnapshot);

  useEffect(() => {
    if (filterCache.has(key)) return;
    const controller = new AbortController();
    const ids = key ? (key.split(",") as CategoryId[]) : [];
    fetchAvailableFilters(ids, controller.signal)
      .then((data) => {
        filterCache.set(key, data);
        notify();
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
        notify();
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  return { available, localities };
}
