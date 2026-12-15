import type { LightSpecification, MapLibreMap, SkySpecification } from "maplibre-gl";
import { sunPosition } from "./sun";

/*
 * Light and sky from where the sun really is over Bengaluru right now: low
 * and golden after sunrise and before sunset, high and white at midday, and
 * the shading on buildings and hills turning with it through the day.
 */

const BENGALURU = { latitude: 12.9716, longitude: 77.5946 };

/** Below this sun altitude (end of civil twilight) it's night. */
const NIGHT_BELOW = -6;

export type Phase = "day" | "night";

export const HILLSHADE_LAYER = "hillshade";

/** Plain daylight: the sun well up. Also the look before the clock is known. */
export const SKY: SkySpecification = {
  "sky-color": "#8fbbe8",
  "horizon-color": "#e4eef6",
  "fog-color": "#eef1ef",
  "sky-horizon-blend": 0.5,
  "horizon-fog-blend": 0.6,
  "fog-ground-blend": 0.8,
  "atmosphere-blend": 0,
};

export const SUN: LightSpecification = {
  anchor: "map",
  position: [1.5, 150, 40],
  color: "#fff6e8",
  intensity: 0.45,
};

/** Colours by sun altitude (degrees): dusk, sunset, golden hour, full day. */
const STOPS = [-6, 0, 6, 20];
// Kept soft: MapLibre multiplies every wall colour by the light, so a strong
// orange would turn the whole city one brown.
const LIGHT = ["#e2d6dc", "#ffe2c8", "#ffeedb", "#fff6e8"];
const INTENSITY = [0.3, 0.38, 0.42, 0.45];
const SKY_COLOUR = ["#3b4f7e", "#7d99c8", "#93b6e0", "#8fbbe8"];
const HORIZON = ["#e39a7a", "#f6c08f", "#f1dcc0", "#e4eef6"];
const FOG = ["#d9b9a8", "#efd9c2", "#f0e8dc", "#eef1ef"];

function blend<T extends string | number>(values: T[], altitude: number): T {
  if (altitude <= STOPS[0]) return values[0];
  for (let i = 1; i < STOPS.length; i++) {
    if (altitude <= STOPS[i]) {
      const t = (altitude - STOPS[i - 1]) / (STOPS[i] - STOPS[i - 1]);
      return mix(values[i - 1], values[i], t) as T;
    }
  }
  return values[values.length - 1];
}

function mix(a: string | number, b: string | number, t: number): string | number {
  if (typeof a === "number" && typeof b === "number") return a + (b - a) * t;
  const ca = rgb(String(a));
  const cb = rgb(String(b));
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export function phaseAt(date: Date): Phase {
  return sunPosition(date, BENGALURU.latitude, BENGALURU.longitude).altitude < NIGHT_BELOW ? "night" : "day";
}

/** Light and sky for `date`. */
export function daylight(date: Date): { light: LightSpecification; sky: SkySpecification; sunAzimuth: number } {
  const { altitude, azimuth } = sunPosition(date, BENGALURU.latitude, BENGALURU.longitude);
  // Polar angle 0 is straight overhead. Kept off the extremes so walls always read as 3D.
  const polar = Math.min(80, Math.max(20, 90 - altitude));
  return {
    light: {
      anchor: "map",
      position: [1.5, azimuth, polar],
      color: blend(LIGHT, altitude),
      intensity: blend(INTENSITY, altitude),
    },
    sky: {
      ...SKY,
      "sky-color": blend(SKY_COLOUR, altitude),
      "horizon-color": blend(HORIZON, altitude),
      "fog-color": blend(FOG, altitude),
    },
    sunAzimuth: azimuth,
  };
}

/** Light the map for `date`: sun, sky, and hill shading from the sun's side. */
export function applyDaylight(map: MapLibreMap, date = new Date()): void {
  const { light, sky, sunAzimuth } = daylight(date);
  map.setLight(light);
  map.setSky(sky);
  if (map.getLayer(HILLSHADE_LAYER))
    map.setPaintProperty(HILLSHADE_LAYER, "hillshade-illumination-direction", Math.round(sunAzimuth));
}
