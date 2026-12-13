import type {
  CircleLayerSpecification,
  ExpressionSpecification,
  FillLayerSpecification,
  GeoJSONSourceSpecification,
  LineLayerSpecification,
  SymbolLayerSpecification,
} from "maplibre-gl";
import { CATEGORIES } from "./categories";
import { MARKER_FALLBACK, PIN_FALLBACK, markerImageId, pinImageId } from "./map-markers";

/** Source and layer ids for places on the map. */
export const PLACES_SOURCE = "places";
export const CLUSTER_LAYER = "place-clusters";
export const CLUSTER_HALO_LAYER = "place-cluster-halos";
export const CLUSTER_COUNT_LAYER = "place-cluster-counts";
export const POINT_LAYER = "place-points";
export const SELECTED_SOURCE = "selected-place";
export const SELECTED_HALO_LAYER = "selected-place-halo";
export const SELECTED_LAYER = "selected-place-pin";

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

/** MapLibre's built-in clustering (plan.md §1): no extra library. */
export const placesSource: GeoJSONSourceSpecification = {
  type: "geojson",
  data: EMPTY,
  cluster: true,
  clusterRadius: 50,
  // Past this zoom every place is its own point.
  clusterMaxZoom: 15,
};

/** Image id per category, as registered by lib/map-markers.ts. */
function categoryImage(prefix: (id: string) => string, fallback: string): ExpressionSpecification {
  return [
    "match",
    ["get", "category"],
    ...CATEGORIES.flatMap((c) => [c.id, prefix(c.id)]),
    fallback,
  ] as unknown as ExpressionSpecification;
}

const isCluster: ExpressionSpecification = ["has", "point_count"];

const CLUSTER_COLOR = "#18181b";
const clusterRadius: ExpressionSpecification = [
  "step",
  ["get", "point_count"],
  15,
  25,
  18,
  100,
  22,
  500,
  27,
];

/** A soft ring around each cluster, sized with it. */
export const clusterHaloLayer: CircleLayerSpecification = {
  id: CLUSTER_HALO_LAYER,
  type: "circle",
  source: PLACES_SOURCE,
  filter: isCluster,
  paint: {
    "circle-color": CLUSTER_COLOR,
    "circle-opacity": 0.12,
    "circle-radius": ["+", clusterRadius, 6],
  },
};

export const clusterLayer: CircleLayerSpecification = {
  id: CLUSTER_LAYER,
  type: "circle",
  source: PLACES_SOURCE,
  filter: isCluster,
  paint: {
    "circle-color": CLUSTER_COLOR,
    "circle-radius": clusterRadius,
    "circle-stroke-color": "#ffffff",
    "circle-stroke-width": 2.5,
  },
};

export const clusterCountLayer: SymbolLayerSpecification = {
  id: CLUSTER_COUNT_LAYER,
  type: "symbol",
  source: PLACES_SOURCE,
  filter: isCluster,
  layout: {
    "text-field": ["get", "point_count_abbreviated"],
    // A font the OpenFreeMap style serves glyphs for.
    "text-font": ["Noto Sans Bold"],
    "text-size": ["step", ["get", "point_count"], 12, 100, 13, 500, 14],
    "text-allow-overlap": true,
  },
  paint: { "text-color": "#ffffff" },
};

/** Each place: a round badge in its category colour with its icon. */
export const pointLayer: SymbolLayerSpecification = {
  id: POINT_LAYER,
  type: "symbol",
  source: PLACES_SOURCE,
  filter: ["!", isCluster],
  layout: {
    "icon-image": categoryImage(markerImageId, MARKER_FALLBACK),
    // Smaller when zoomed out, full size up close.
    "icon-size": ["interpolate", ["linear"], ["zoom"], 11, 0.6, 14, 0.8, 17, 1],
    "icon-allow-overlap": true,
    "icon-ignore-placement": true,
  },
};

/**
 * The selected place has its own unclustered source, so its pin shows even
 * when category filters, clustering or the loaded area would hide its marker.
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
