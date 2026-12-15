import type { FillExtrusionLayerSpecification, GeoJSONSourceSpecification, MapLibreMap } from "maplibre-gl";
import type { TreeFeatureCollection } from "./api/types";

/*
 * Trees on the 3D map: only the trees mapped in OpenStreetMap, each where it
 * was mapped. Each is drawn as a trunk and one or two stacked crown pieces,
 * shaped by its form (broadleaved, conifer or palm). A height or crown width
 * tagged in OSM is used as it is; where none is tagged, a typical size for
 * that form is drawn, like a building's shade: for a readable map, not a
 * record of the tree.
 */

export const TREES_SOURCE = "trees";
export const TREE_TRUNK_LAYER = "trees-trunk";
export const TREE_CROWN_LAYER = "trees-crown";

/** Trees grow up between these zooms, a little after the buildings. */
export const TREES_FROM_ZOOM = 14.5;
const TREES_FULL_ZOOM = 16;

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
export const treesSource: GeoJSONSourceSpecification = { type: "geojson", data: EMPTY };

type Form = "broadleaved" | "needleleaved" | "palm";
type Piece = { radius: number; base: number; top: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Trunk radius, then crown pieces from the bottom up, in metres. */
function shape(form: Form, height: number | null, crownDiameter: number | null): { trunk: Piece; crown: Piece[] } {
  if (form === "palm") {
    const h = height ?? 12;
    const r = (crownDiameter ?? 6) / 2;
    return {
      trunk: { radius: 0.22, base: 0, top: h - 0.6 },
      crown: [
        { radius: r, base: h - 1.4, top: h - 0.6 },
        { radius: r * 0.45, base: h - 0.6, top: h },
      ],
    };
  }
  if (form === "needleleaved") {
    const h = height ?? 11;
    const r = (crownDiameter ?? clamp(h * 0.35, 2, 6)) / 2;
    return {
      trunk: { radius: 0.25, base: 0, top: h * 0.3 },
      crown: [
        { radius: r, base: h * 0.2, top: h * 0.62 },
        { radius: r * 0.55, base: h * 0.62, top: h },
      ],
    };
  }
  const h = height ?? 9;
  const r = (crownDiameter ?? clamp(h * 0.7, 3, 14)) / 2;
  return {
    trunk: { radius: h > 15 ? 0.45 : 0.28, base: 0, top: h * 0.45 },
    crown: [
      { radius: r, base: h * 0.35, top: h * 0.85 },
      { radius: r * 0.65, base: h * 0.85, top: h },
    ],
  };
}

const METRES_PER_DEGREE = 111_320;

function ring(lng: number, lat: number, radius: number, sides: number): GeoJSON.Position[] {
  const dLat = radius / METRES_PER_DEGREE;
  const dLng = radius / (METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180));
  const points: GeoJSON.Position[] = [];
  for (let i = 0; i <= sides; i++) {
    const a = ((i % sides) / sides) * 2 * Math.PI;
    points.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return points;
}

/** The trees as extrudable polygons: a trunk and crown pieces each. */
export function treeShapes(trees: TreeFeatureCollection): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  for (const tree of trees.features) {
    const [lng, lat] = tree.geometry.coordinates;
    const form: Form = tree.properties.form ?? "broadleaved";
    const { trunk, crown } = shape(form, tree.properties.height_m, tree.properties.crown_diameter_m);
    const shade = tree.id % 4;
    const piece = (p: Piece, part: "trunk" | "crown", sides: number): GeoJSON.Feature => ({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [ring(lng, lat, p.radius, sides)] },
      properties: { part, form, shade, base: p.base, top: p.top },
    });
    features.push(piece(trunk, "trunk", 5));
    for (const p of crown) features.push(piece(p, "crown", 10));
  }
  return { type: "FeatureCollection", features };
}

const rising = (property: string) => [
  "interpolate",
  ["linear"],
  ["zoom"],
  TREES_FROM_ZOOM,
  0,
  TREES_FULL_ZOOM,
  ["get", property],
];

/** Leaf greens per form, four shades each so neighbours don't merge. */
export const CROWN_GREENS: Record<Form, string[]> = {
  broadleaved: ["#5d8b47", "#6a9750", "#54803f", "#77a35a"],
  needleleaved: ["#3d6a45", "#46744c", "#37603f", "#4f7d53"],
  palm: ["#7ea653", "#89b05c", "#73994b", "#93b866"],
};

export function crownColour(greens: Record<Form, string[]>): unknown {
  return [
    "match",
    ["get", "form"],
    ...(["needleleaved", "palm"] as const).flatMap((form) => [
      form,
      ["match", ["get", "shade"], 0, greens[form][0], 1, greens[form][1], 2, greens[form][2], greens[form][3]],
    ]),
    [
      "match",
      ["get", "shade"],
      0,
      greens.broadleaved[0],
      1,
      greens.broadleaved[1],
      2,
      greens.broadleaved[2],
      greens.broadleaved[3],
    ],
  ];
}

const layer = (id: string, part: "trunk" | "crown", paint: Record<string, unknown>) =>
  ({
    id,
    type: "fill-extrusion",
    source: TREES_SOURCE,
    minzoom: TREES_FROM_ZOOM,
    filter: ["==", ["get", "part"], part],
    paint: {
      "fill-extrusion-base": rising("base"),
      "fill-extrusion-height": rising("top"),
      "fill-extrusion-opacity": ["interpolate", ["linear"], ["zoom"], TREES_FROM_ZOOM, 0, 15.2, 1],
      "fill-extrusion-vertical-gradient": true,
      ...paint,
    },
  }) as unknown as FillExtrusionLayerSpecification;

/** Add the (empty) trees source and layers, under the labels and place markers. */
export function addTrees(map: MapLibreMap): void {
  if (map.getSource(TREES_SOURCE)) return;
  map.addSource(TREES_SOURCE, treesSource);
  const firstSymbol = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
  map.addLayer(layer(TREE_TRUNK_LAYER, "trunk", { "fill-extrusion-color": "#6e5641" }), firstSymbol);
  map.addLayer(layer(TREE_CROWN_LAYER, "crown", { "fill-extrusion-color": crownColour(CROWN_GREENS) }), firstSymbol);
}
