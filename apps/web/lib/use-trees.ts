"use client";

import { useEffect, useState } from "react";
import { fetchTrees, type BBox } from "./api/client";
import type { TreeFeatureCollection } from "./api/types";
import { TREES_FROM_ZOOM } from "./map-trees";

const DEBOUNCE_MS = 300;

/**
 * Trees for the current view, fetched only when zoomed in far enough to see
 * them. Zooming out keeps the last set (the layer hides itself). A failed
 * request leaves the map without trees; nothing else depends on them.
 */
export function useTrees(bbox: BBox | null, zoom: number | null): TreeFeatureCollection | null {
  const [trees, setTrees] = useState<TreeFeatureCollection | null>(null);
  const close = bbox !== null && zoom !== null && zoom >= TREES_FROM_ZOOM - 0.5;
  const key = close ? bbox.map((n) => n.toFixed(4)).join(",") : null;

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchTrees(key.split(",").map(Number) as BBox, controller.signal)
        .then(setTrees)
        .catch(() => {
          // Trees are decoration on top of the data: no error shown for them.
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key]);

  return trees;
}
