import { MIN_ZOOM } from "./map-config";
import type { MapViewState } from "./map-view";

/*
 * First visit: the map opens zoomed out and flat over the city, then glides
 * down into the tilted 3D view. Once per browser, never for a shared link
 * (it opens where it points), and never with reduced motion. Any touch,
 * drag or zoom during the flight stops it where it is.
 */

const SEEN_KEY = "blr-atlas:intro-seen";
export const INTRO_DURATION_MS = 4500;

/** Browser-only: whether this visitor should get the fly-in. Marks it as seen. */
export function takeIntro(): boolean {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    if (localStorage.getItem(SEEN_KEY)) return false;
    localStorage.setItem(SEEN_KEY, "1");
    return true;
  } catch {
    return false; // storage blocked: we couldn't remember it, so don't replay it every visit
  }
}

/** Where the flight starts: higher, flat, and turned a little, over the same centre. */
export function introStart(view: MapViewState): MapViewState {
  return {
    ...view,
    zoom: Math.max(MIN_ZOOM, view.zoom - 1.8),
    pitch: 0,
    bearing: view.bearing - 40,
  };
}
