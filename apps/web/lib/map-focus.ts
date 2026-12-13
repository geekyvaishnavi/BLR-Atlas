import type { BBox } from "./api/client";

/**
 * A request to move the map, e.g. after choosing a search result. A new
 * object each time, so choosing the same result twice still moves the map.
 */
export type MapFocus =
  | {
      kind: "point";
      longitude: number;
      latitude: number;
      zoom: number;
      /** The place's details open too: centre it in the map space they leave. */
      withDetails?: boolean;
    }
  | { kind: "bounds"; bbox: BBox };

/** Close enough to see the place among its neighbours. */
export const PLACE_FOCUS_ZOOM = 16;
