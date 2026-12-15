import { BENGALURU_CENTER, DEFAULT_ZOOM, MAX_PITCH, MIN_ZOOM, TILT_PITCH } from "./map-config";

/**
 * Where the map is looking. Stored in the URL as
 * ?map=zoom/latitude/longitude[/bearing/pitch]: rotation and tilt are added
 * only when they differ from the default (facing north, TILT_PITCH), so a
 * shared link opens the same 3D view and older links still work.
 */
export type MapViewState = {
  longitude: number;
  latitude: number;
  zoom: number;
  /** Degrees clockwise from north. */
  bearing: number;
  /** Degrees from looking straight down. */
  pitch: number;
};

export const MAP_PARAM = "map";

const [defaultLng, defaultLat] = BENGALURU_CENTER as [number, number];
export const DEFAULT_VIEW: MapViewState = {
  longitude: defaultLng,
  latitude: defaultLat,
  zoom: DEFAULT_ZOOM,
  bearing: 0,
  pitch: TILT_PITCH,
};

/** Parse ?map=; anything malformed or far from Bengaluru falls back to the default view. */
export function parseMapView(value: string | null): MapViewState {
  const parts = value?.split("/").map(Number);
  if (!parts || (parts.length !== 3 && parts.length !== 5) || parts.some((n) => !Number.isFinite(n))) {
    return DEFAULT_VIEW;
  }
  const [zoom, latitude, longitude, bearing = 0, pitch = TILT_PITCH] = parts;
  const nearBengaluru = Math.abs(latitude - defaultLat) < 2 && Math.abs(longitude - defaultLng) < 2;
  if (!nearBengaluru || zoom < MIN_ZOOM || zoom > 22) return DEFAULT_VIEW;
  return {
    longitude,
    latitude,
    zoom,
    bearing: Math.abs(bearing) <= 180 ? bearing : 0,
    pitch: pitch >= 0 && pitch <= MAX_PITCH ? pitch : TILT_PITCH,
  };
}

type FormatInput = Pick<MapViewState, "zoom" | "latitude" | "longitude"> & Partial<MapViewState>;

export function formatMapView({ zoom, latitude, longitude, bearing = 0, pitch = TILT_PITCH }: FormatInput): string {
  const base = `${zoom.toFixed(2)}/${latitude.toFixed(5)}/${longitude.toFixed(5)}`;
  const turned = Math.round(bearing) !== 0;
  const tilted = Math.round(pitch) !== TILT_PITCH;
  return turned || tilted ? `${base}/${Math.round(bearing)}/${Math.round(pitch)}` : base;
}
