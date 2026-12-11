"use client";

import { useCallback, useEffect, useState } from "react";
import type { CategoryId } from "./categories";
import { fetchPlaces, type BBox } from "./api/client";
import type { PlaceFeatureCollection } from "./api/types";

const DEBOUNCE_MS = 250;

export type PlacesState =
  | { status: "idle"; data: null }
  | { status: "loading"; data: PlaceFeatureCollection | null }
  | { status: "success"; data: PlaceFeatureCollection }
  | { status: "error"; data: PlaceFeatureCollection | null; message: string };

/**
 * Places for the current map view and categories. Requests are debounced and
 * the previous one is aborted, so fast panning only fetches where you stop.
 * While loading or after an error, the last good data stays on the map.
 */
export function usePlaces(bbox: BBox | null, categories: readonly CategoryId[]) {
  const [state, setState] = useState<PlacesState>({ status: "idle", data: null });
  const [attempt, setAttempt] = useState(0);
  const categoriesKey = categories.join(",");

  useEffect(() => {
    if (!bbox) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setState((s) => ({ status: "loading", data: s.data }));
      const ids = categoriesKey ? (categoriesKey.split(",") as CategoryId[]) : [];
      fetchPlaces({ bbox, categories: ids }, controller.signal)
        .then((data) => setState({ status: "success", data }))
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          const message = error instanceof Error ? error.message : "Something went wrong.";
          setState((s) => ({ status: "error", data: s.data, message }));
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [bbox, categoriesKey, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}
