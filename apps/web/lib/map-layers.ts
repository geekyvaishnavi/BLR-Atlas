import type {
  CircleLayerSpecification,
  ExpressionSpecification,
  FillLayerSpecification,
  GeoJSONSourceSpecification,
  LineLayerSpecification,
  SymbolLayerSpecification,
} from "maplibre-gl";
import { CATEGORIES } from "./categories";
import {
  MARKER_FALLBACK,
  MARKER_FALLBACK_COLOR,
  PIN_FALLBACK,
  markerImageId,
  pinImageId,
} from "./map-markers";

/** Source and layer ids for places on the map. */
export const PLACES_SOURCE = "places";
export const DOT_LAYER = "place-dots";
export const DOT_HIT_LAYER = "place-dot-hits";
export const POINT_LAYER = "place-points";
export const HOVER_LAYER = "place-hover";
export const SELECTED_SOURCE = "selected-place";
export const SELECTED_HALO_LAYER = "selected-place-halo";
export const SELECTED_LAYER = "selected-place-pin";

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

/**
 * Every place is drawn, never clustered: the point of the map is to see what
 * is where at a glance, and a cluster only says how many. Zoomed out, each
 * place is a small dot in its category colour; from BADGE_ZOOM it becomes a
 * badge with the category icon.
 */
export const placesSource: GeoJSONSourceSpecification = {
  type: "geojson",
  data: EMPTY,
  // Feature ids for the hover state (MapView sets `hover` on the place under the pointer).
  promoteId: "id",
};

const HOVERED: ExpressionSpecification = ["boolean", ["feature-state", "hover"], false];

export const BADGE_ZOOM = 15;

/** Image id per category, as registered by lib/map-markers.ts. */
function categoryImage(prefix: (id: string) => string, fallback: string): ExpressionSpecification {
  return [
    "match",
    ["get", "category"],
    ...CATEGORIES.flatMap((c) => [c.id, prefix(c.id)]),
    fallback,
  ] as unknown as ExpressionSpecification;
}

export const categoryColor = [
  "match",
  ["get", "category"],
  ...CATEGORIES.flatMap((c) => [c.id, c.color]),
  MARKER_FALLBACK_COLOR,
] as unknown as ExpressionSpecification;

/** Dot radius in px by zoom: small enough that the city view stays readable, growing as you zoom in. */
const DOT_RADII = [
  [9, 2],
  [11, 3],
  [13, 4.5],
  [BADGE_ZOOM, 6],
] as const;

/**
 * `zoom` may only sit at the top of an expression, so the hit area gets its
 * own curve. `hoverExtra` grows the hovered place's dot.
 */
function radiusByZoom(extra: number, hoverExtra = 0): ExpressionSpecification {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    ...DOT_RADII.flatMap(([zoom, radius]) => [
      zoom,
      hoverExtra ? ["case", HOVERED, radius + extra + hoverExtra, radius + extra] : radius + extra,
    ]),
  ] as unknown as ExpressionSpecification;
}

const dotRadius = radiusByZoom(0, 2.5);

/** Zoomed out: one coloured dot per place, with a thin white edge so neighbours stay apart. */
export const dotLayer: CircleLayerSpecification = {
  id: DOT_LAYER,
  type: "circle",
  source: PLACES_SOURCE,
  maxzoom: BADGE_ZOOM,
  paint: {
    "circle-color": categoryColor,
    "circle-radius": dotRadius,
    "circle-opacity": 0.9,
    "circle-stroke-color": "#ffffff",
    "circle-stroke-width": [
      "interpolate",
      ["linear"],
      ["zoom"],
      9,
      ["case", HOVERED, 1.5, 0.5],
      13,
      ["case", HOVERED, 2, 1],
    ],
    "circle-stroke-opacity": 0.9,
  },
};

/**
 * An invisible, larger circle under each dot, so small dots are easy to hover
 * and tap. Clicks and the tooltip listen here, not on the dots.
 */
export const dotHitLayer: CircleLayerSpecification = {
  id: DOT_HIT_LAYER,
  type: "circle",
  source: PLACES_SOURCE,
  maxzoom: BADGE_ZOOM,
  paint: {
    "circle-color": "#000000",
    "circle-opacity": 0,
    "circle-radius": radiusByZoom(4),
  },
};

/**
 * Close up, a soft ring in the category colour behind the hovered badge
 * (symbol layout can't change per feature state, so the badge itself can't grow).
 */
export const hoverLayer: CircleLayerSpecification = {
  id: HOVER_LAYER,
  type: "circle",
  source: PLACES_SOURCE,
  minzoom: BADGE_ZOOM,
  paint: {
    "circle-color": categoryColor,
    "circle-radius": ["interpolate", ["linear"], ["zoom"], BADGE_ZOOM, 18, 17, 22],
    "circle-opacity": ["case", HOVERED, 0.3, 0],
    "circle-stroke-color": categoryColor,
    "circle-stroke-width": 1.5,
    "circle-stroke-opacity": ["case", HOVERED, 0.6, 0],
  },
};

/** Close up: a round badge in the category colour with its icon. */
export const pointLayer: SymbolLayerSpecification = {
  id: POINT_LAYER,
  type: "symbol",
  source: PLACES_SOURCE,
  minzoom: BADGE_ZOOM,
  layout: {
    "icon-image": categoryImage(markerImageId, MARKER_FALLBACK),
    "icon-size": ["interpolate", ["linear"], ["zoom"], BADGE_ZOOM, 0.8, 17, 1],
    "icon-allow-overlap": true,
    "icon-ignore-placement": true,
  },
};

/**
 * The selected place has its own source, so its pin shows even
 * when category filters or the loaded area would hide its marker.
 */
export const selectedSource: GeoJSONSourceSpecification = { type: "geojson", data: EMPTY };

/** A small shadow on the ground under the pin's tip. */
export const selectedHaloLayer: CircleLayerSpecification = {
  id: SELECTED_HALO_LAYER,
  type: "circle",
  source: SELECTED_SOURCE,
  paint: {
    "circle-color": "#18181b",
    "circle-opacity": 0.25,
    "circle-radius": 4,
    "circle-blur": 0.6,
  },
};

/** Teardrop pin with the category icon; its tip marks the spot. */
export const selectedLayer: SymbolLayerSpecification = {
  id: SELECTED_LAYER,
  type: "symbol",
  source: SELECTED_SOURCE,
  layout: {
    "icon-image": categoryImage(pinImageId, PIN_FALLBACK),
    "icon-anchor": "bottom",
    // The image keeps 3px under the tip for its shadow.
    "icon-offset": [0, 3],
    "icon-allow-overlap": true,
    "icon-ignore-placement": true,
  },
};

export type SelectedPoint = { id: number; longitude: number; latitude: number; category: string };

export function selectedData(point: SelectedPoint | null): GeoJSON.FeatureCollection {
  if (!point) return EMPTY;
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        id: point.id,
        geometry: { type: "Point", coordinates: [point.longitude, point.latitude] },
        properties: { id: point.id, category: point.category },
      },
    ],
  };
}

/** The "within N km" circle, around the map centre or your location. */
export const DISTANCE_SOURCE = "distance";
export const distanceSource: GeoJSONSourceSpecification = { type: "geojson", data: EMPTY };

export const distanceFillLayer: FillLayerSpecification = {
  id: "distance-fill",
  type: "fill",
  source: DISTANCE_SOURCE,
  paint: { "fill-color": "#18181b", "fill-opacity": 0.04 },
};

export const distanceLineLayer: LineLayerSpecification = {
  id: "distance-line",
  type: "line",
  source: DISTANCE_SOURCE,
  paint: { "line-color": "#18181b", "line-width": 1.5, "line-dasharray": [2, 2], "line-opacity": 0.6 },
};

/** A circle of `radiusM` metres as a 64-sided polygon (accurate enough at city scale). */
export function circleData(
  centre: [number, number] | null,
  radiusM: number | null,
): GeoJSON.FeatureCollection {
  if (!centre || !radiusM) return EMPTY;
  const [lng, lat] = centre;
  const dLat = radiusM / 110_540;
  const dLng = radiusM / (111_320 * Math.cos((lat * Math.PI) / 180));
  const ring: [number, number][] = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    ring.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return {
    type: "FeatureCollection",
    features: [{ type: "Feature", geometry: { type: "Polygon", coordinates: [ring] }, properties: {} }],
  };
}

/** "You are here": a dot, plus a halo showing how accurate the fix is. */
export const USER_LOCATION_SOURCE = "user-location";
export const userLocationSource: GeoJSONSourceSpecification = { type: "geojson", data: EMPTY };

const USER_BLUE = "#2563eb";

export const userAccuracyLayer: FillLayerSpecification = {
  id: "user-location-accuracy",
  type: "fill",
  source: USER_LOCATION_SOURCE,
  filter: ["==", ["geometry-type"], "Polygon"],
  paint: { "fill-color": USER_BLUE, "fill-opacity": 0.12 },
};

export const userDotLayer: CircleLayerSpecification = {
  id: "user-location-dot",
  type: "circle",
  source: USER_LOCATION_SOURCE,
  filter: ["==", ["geometry-type"], "Point"],
  paint: {
    "circle-color": USER_BLUE,
    "circle-radius": 7,
    "circle-stroke-color": "#ffffff",
    "circle-stroke-width": 2.5,
  },
};

export type UserPoint = { longitude: number; latitude: number; accuracyM: number };

export function userLocationData(point: UserPoint | null): GeoJSON.FeatureCollection {
  if (!point) return EMPTY;
  const centre: [number, number] = [point.longitude, point.latitude];
  return {
    type: "FeatureCollection",
    features: [
      ...circleData(centre, point.accuracyM).features,
      { type: "Feature", geometry: { type: "Point", coordinates: centre }, properties: {} },
    ],
  };
}
