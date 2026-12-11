"use client";

import { useCallback, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { parseCategoryIds, type CategoryId } from "./categories";
import { replaceSearchParams, setOrDelete } from "./url-state";

const PARAM = "categories";

/**
 * Selected categories live in the URL (`?categories=cafe,park`) so views are
 * shareable. Components using this must sit inside a <Suspense> boundary.
 */
export function useSelectedCategories() {
  const searchParams = useSearchParams();

  const selected = useMemo(() => parseCategoryIds(searchParams.get(PARAM)), [searchParams]);

  const setSelected = useCallback((ids: CategoryId[]) => {
    replaceSearchParams((params) => setOrDelete(params, PARAM, ids.join(",") || null));
  }, []);

  const toggle = useCallback(
    (id: CategoryId) => {
      setSelected(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);
    },
    [selected, setSelected],
  );

  return { selected, toggle, clear: () => setSelected([]) };
}
