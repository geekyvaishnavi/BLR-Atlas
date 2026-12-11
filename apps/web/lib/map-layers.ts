import type {
  CircleLayerSpecification,
  ExpressionSpecification,
  FillLayerSpecification,
  GeoJSONSourceSpecification,
  LineLayerSpecification,
  SymbolLayerSpecification,
} from "maplibre-gl";
import { CATEGORIES } from "./categories";

/** Source and layer ids for places on the map. */
export const PLACES_SOURCE = "places";
export const CLUSTER_LAYER = "place-clusters";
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

/** Point colour by category, from lib/categories.ts. */
const categoryColor = [
  "match",
  ["get", "category"],
  ...CATEGORIES.flatMap((c) => [c.id, c.color]),
  "#52525b",
] as unknown as ExpressionSpecification;

const isCluster: ExpressionSpecification = ["has", "point_count"];

export const clusterLayer: CircleLayerSpecification = {
  id: CLUSTER_LAYER,
  type: "circle",
  source: PLACES_SOURCE,
  filter: isCluster,
  paint: {
    "circle-color": "#27272a",
    "circle-opacity": 0.85,
    "circle-radius": ["step", ["get", "point_count"], 14, 25, 18, 100, 23, 500, 28],
    "circle-stroke-color": "#ffffff",
    "circle-stroke-width": 2,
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
    "text-size": 12,
    "text-allow-overlap": true,
  },
  paint: { "text-color": "#ffffff" },
};

export const pointLayer: CircleLayerSpecification = {
  id: POINT_LAYER,
  type: "circle",
  source: PLACES_SOURCE,
  filter: ["!", isCluster],
  paint: {
    "circle-color": categoryColor,
    "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 5, 17, 8],
    "circle-stroke-color": "#ffffff",
    "circle-stroke-width": 1.5,
  },
};

/**
 * The selected place has its own unclustered source, so its pin shows even
 * when category filters, clustering or the loaded area would hide its dot.
 */
export const selectedSource: GeoJSONSourceSpecification = { type: "geojson", data: EMPTY };

export const selectedHaloLayer: CircleLayerSpecification = {
  id: SELECTED_HALO_LAYER,
  type: "circle",
  source: SELECTED_SOURCE,
  paint: {
    "circle-color": "#18181b",
    "circle-opacity": 0.15,
    "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 14, 17, 22],
  },
};

export const selectedLayer: CircleLayerSpecification = {
  id: SELECTED_LAYER,
  type: "circle",
  source: SELECTED_SOURCE,
  paint: {
    "circle-color": categoryColor,
    "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 7, 17, 11],
    "circle-stroke-color": "#18181b",
    "circle-stroke-width": 3,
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

/** The "within N km of the map centre" circle. */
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
