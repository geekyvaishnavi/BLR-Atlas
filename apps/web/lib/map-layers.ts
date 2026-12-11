import type {
  CircleLayerSpecification,
  ExpressionSpecification,
  GeoJSONSourceSpecification,
  SymbolLayerSpecification,
} from "maplibre-gl";
import { CATEGORIES } from "./categories";

/** Source and layer ids for places on the map. */
export const PLACES_SOURCE = "places";
export const CLUSTER_LAYER = "place-clusters";
export const CLUSTER_COUNT_LAYER = "place-cluster-counts";
export const POINT_LAYER = "place-points";
export const SELECTED_LAYER = "place-selected";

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

/** A ring around the selected place; its filter is set per selection. */
export const selectedLayer: CircleLayerSpecification = {
  id: SELECTED_LAYER,
  type: "circle",
  source: PLACES_SOURCE,
  filter: selectedFilter(null),
  paint: {
    "circle-color": categoryColor,
    "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 9, 17, 12],
    "circle-stroke-color": "#18181b",
    "circle-stroke-width": 3,
  },
};

export function selectedFilter(id: number | null): ExpressionSpecification {
  return ["all", ["!", isCluster], ["==", ["get", "id"], id ?? -1]];
}
