"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, fetchPlace } from "./api/client";
import type { PlaceDetail } from "./api/types";

export type PlaceDetailState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; place: PlaceDetail }
  | { status: "not-found" }
  | { status: "error"; message: string };

// Details don't change while the page is open, so back/forward and
// reselecting a place don't refetch.
const cache = new Map<number, PlaceDetail>();

/** Full details for the selected place, or idle when nothing is selected. */
export function usePlaceDetail(id: number | null) {
  const [fetched, setFetched] = useState<{ id: number; state: PlaceDetailState } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (id === null || cache.has(id)) return;
    const controller = new AbortController();
    fetchPlace(id, controller.signal)
      .then((place) => {
        cache.set(id, place);
        setFetched({ id, state: { status: "success", place } });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const state: PlaceDetailState =
          error instanceof ApiError && error.status === 404
            ? { status: "not-found" }
            : {
                status: "error",
                message: error instanceof Error ? error.message : "Something went wrong.",
              };
        setFetched({ id, state });
      });
    return () => controller.abort();
  }, [id, attempt]);

  const retry = useCallback(() => {
    setFetched(null);
    setAttempt((n) => n + 1);
  }, []);

  let state: PlaceDetailState = { status: "idle" };
  if (id !== null) {
    const cached = cache.get(id);
    if (cached) state = { status: "success", place: cached };
    else if (fetched?.id === id) state = fetched.state;
    else state = { status: "loading" };
  }
  return { state, retry };
}
