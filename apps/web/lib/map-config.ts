import type { LngLatLike } from "maplibre-gl";

/** Central Bengaluru, roughly around MG Road. [lng, lat] order, as MapLibre expects. */
export const BENGALURU_CENTER: LngLatLike = [77.5946, 12.9716];
export const DEFAULT_ZOOM = 11;

/** [west, south, east, north]: the area the data covers. Same as apps/api/app/geo.py BENGALURU_BBOX. */
export const BENGALURU_BBOX: [number, number, number, number] = [77.3, 12.65, 77.85, 13.25];
export const MIN_ZOOM = 9;

/** Camera tilt in 3D mode: enough to stand the buildings up, low enough that the city still fits on screen. */
export const TILT_PITCH = 50;
export const MAX_PITCH = 70;

/**
 * Free, keyless vector basemap (OpenFreeMap "Positron" style): muted greys,
 * so the coloured category markers stand out.
 */
export const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

/** Served from public/ by scripts/copy-maplibre-worker.mjs. */
export const MAPLIBRE_WORKER_URL = "/maplibre/maplibre-gl-worker.mjs";

/**
 * The tiles already credit OpenFreeMap and OpenMapTiles. We add the explicit
 * OSM notice: the data is ODbL and the credit must stay visible next to the map.
 */
export const MAP_ATTRIBUTION =
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>';
