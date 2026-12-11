"use client";

import { useEffect, useState } from "react";
import { fetchSearch } from "./api/client";
import type { SearchResults } from "./api/types";

export const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 200;

export type SearchState =
  | { status: "idle" }
  // `previous`: the last results, kept on screen while typing to avoid flicker.
  | { status: "loading"; query: string; previous: SearchResults | null }
  | { status: "success"; query: string; results: SearchResults }
  | { status: "error"; query: string };

/** Debounced suggestions for `query`; the previous request is aborted on each keystroke. */
export function useSearch(query: string): SearchState {
  const trimmed = query.trim();
  const [fetched, setFetched] = useState<SearchState>({ status: "idle" });

  useEffect(() => {
    if (trimmed.length < MIN_QUERY_LENGTH) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchSearch(trimmed, controller.signal)
        .then((results) => setFetched({ status: "success", query: trimmed, results }))
        .catch(() => {
          if (!controller.signal.aborted) setFetched({ status: "error", query: trimmed });
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  if (trimmed.length < MIN_QUERY_LENGTH) return { status: "idle" };
  if (fetched.status !== "idle" && fetched.query === trimmed) return fetched;
  const previous = fetched.status === "success" ? fetched.results : null;
  return { status: "loading", query: trimmed, previous };
}
