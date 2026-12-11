import { BENGALURU_CENTER, DEFAULT_ZOOM, MIN_ZOOM } from "./map-config";

/** Where the map is looking. Stored in the URL as ?map=zoom/latitude/longitude. */
export type MapViewState = { longitude: number; latitude: number; zoom: number };

export const MAP_PARAM = "map";

const [defaultLng, defaultLat] = BENGALURU_CENTER as [number, number];
export const DEFAULT_VIEW: MapViewState = {
  longitude: defaultLng,
  latitude: defaultLat,
  zoom: DEFAULT_ZOOM,
};

/** Parse ?map=; anything malformed or far from Bengaluru falls back to the default view. */
export function parseMapView(value: string | null): MapViewState {
  const parts = value?.split("/").map(Number);
  if (!parts || parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return DEFAULT_VIEW;
  const [zoom, latitude, longitude] = parts;
  const nearBengaluru = Math.abs(latitude - defaultLat) < 2 && Math.abs(longitude - defaultLng) < 2;
  if (!nearBengaluru || zoom < MIN_ZOOM || zoom > 22) return DEFAULT_VIEW;
  return { longitude, latitude, zoom };
}

export function formatMapView({ zoom, latitude, longitude }: MapViewState): string {
  return `${zoom.toFixed(2)}/${latitude.toFixed(5)}/${longitude.toFixed(5)}`;
}
