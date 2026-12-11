"use client";

import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { parseCategoryIds, type CategoryId } from "./categories";
import { buildHref } from "./url-state";

const PARAM = "categories";

/**
 * Selected categories live in the URL (`?categories=cafe,park`) so views are
 * shareable. Components using this must sit inside a <Suspense> boundary.
 */
export function useSelectedCategories() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const selected = useMemo(() => parseCategoryIds(searchParams.get(PARAM)), [searchParams]);

  const setSelected = useCallback(
    (ids: CategoryId[]) => {
      const params = new URLSearchParams(searchParams.toString());
      if (ids.length > 0) params.set(PARAM, ids.join(","));
      else params.delete(PARAM);
      router.replace(buildHref(pathname, params), { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const toggle = useCallback(
    (id: CategoryId) => {
      setSelected(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);
    },
    [selected, setSelected],
  );

  return { selected, toggle, clear: () => setSelected([]) };
}
