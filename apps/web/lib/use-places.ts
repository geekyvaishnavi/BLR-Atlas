"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchPlaces, type BBox, type PlacesQuery } from "./api/client";
import type { PlaceFeatureCollection } from "./api/types";

const DEBOUNCE_MS = 250;

export type PlacesState =
  | { status: "idle"; data: null }
  | { status: "loading"; data: PlaceFeatureCollection | null }
  | { status: "success"; data: PlaceFeatureCollection }
  | { status: "error"; data: PlaceFeatureCollection | null; message: string };

/**
 * Places for the current map view, categories and filters. Requests are
 * debounced and the previous one is aborted, so fast panning only fetches
 * where you stop. While loading or after an error, the last good data stays.
 */
export function usePlaces(
  bbox: BBox | null,
  query: Omit<PlacesQuery, "bbox">,
  /** Refetch whenever this changes, e.g. a clock for "open now". */
  refresh?: number | null,
) {
  const [state, setState] = useState<PlacesState>({ status: "idle", data: null });
  const [attempt, setAttempt] = useState(0);
  // A stable key, so a new but equal query object doesn't refetch.
  const key = bbox ? JSON.stringify({ bbox, ...query, refresh }) : null;

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setState((s) => ({ status: "loading", data: s.data }));
      fetchPlaces(JSON.parse(key) as PlacesQuery, controller.signal)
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
  }, [key, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}
