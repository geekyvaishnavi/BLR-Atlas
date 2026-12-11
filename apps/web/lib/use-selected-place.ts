"use client";

import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { buildHref } from "./url-state";

const PARAM = "place";

function parsePlaceId(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/**
 * The selected place lives in the URL (`?place=123`). Selecting pushes a
 * history entry, so the browser back button deselects. Components using this
 * must sit inside a <Suspense> boundary.
 */
export function useSelectedPlace() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const selectedId = useMemo(() => parsePlaceId(searchParams.get(PARAM)), [searchParams]);

  const select = useCallback(
    (id: number) => {
      if (id === selectedId) return;
      const params = new URLSearchParams(searchParams.toString());
      params.set(PARAM, String(id));
      router.push(buildHref(pathname, params), { scroll: false });
    },
    [pathname, router, searchParams, selectedId],
  );

  const clear = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete(PARAM);
    router.replace(buildHref(pathname, params), { scroll: false });
  }, [pathname, router, searchParams]);

  return { selectedId, select, clear };
}
