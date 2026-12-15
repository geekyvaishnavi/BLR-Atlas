import type {
  FillExtrusionLayerSpecification,
  IControl,
  LightSpecification,
  MapLibreMap,
  SkySpecification,
} from "maplibre-gl";
import { MAX_PITCH, TILT_PITCH } from "./map-config";

export { MAX_PITCH, TILT_PITCH };

const BUILDING_WALLS_LAYER = "buildings-3d-walls";
export const BUILDING_PAINTED_LAYER = "buildings-3d-painted";
export const BUILDING_ROOFS_LAYER = "buildings-3d-roofs";

/** From this height (metres) a building is drawn as a tower: concrete and glass, not plaster. */
const TOWER_HEIGHT = 30;
/** Roof slab thickness in metres: it covers the top of the walls with a terrace colour. */
const ROOF_THICKNESS = 0.8;

/*
 * Buildings come from the basemap's own tiles: the OpenMapTiles `building`
 * layer, from OSM. Per building it carries `render_height` and
 * `render_min_height` (the OSM height or levels where tagged, a small default
 * otherwise), `colour` where OSM has building:colour, and `hide_3d` on
 * outlines that are drawn instead as separate building parts.
 *
 * No colour or window here is information about a real building: where OSM
 * has no colour, the shade is picked from the building's id, only so that a
 * street doesn't look like one block. A tagged colour is always used as is.
 */

const height = ["coalesce", ["get", "render_height"], 0];
const minHeight = ["coalesce", ["get", "render_min_height"], 0];

/** Buildings rise from flat between these zooms, so the city view stays uncluttered. */
const RISE_FROM = 14;
const RISE_TO = 15.5;
const rising = (metres: unknown) => ["interpolate", ["linear"], ["zoom"], RISE_FROM, 0, RISE_TO, metres];

const shown = ["!=", ["get", "hide_3d"], true];
const hasColour = ["has", "colour"];

/** Plaster and paint in the colours common on Bengaluru houses and shops. */
export const LOW_RISE_WALLS = ["#f1e6d2", "#ecd0b8", "#f6f4ef", "#e2dfd8", "#e9c9b4", "#efe2b8", "#dfe3d6"];
/** Office towers and apartment blocks: concrete and tinted glass. */
export const TOWER_WALLS = ["#d3d6d8", "#c3ccd4", "#d9d4cc"];
/** Terraces: weathered concrete. */
export const ROOFS = ["#cfd0cc", "#c3c5c2", "#d9d9d4", "#bcbfbd"];

export function pickById(prefixOrColours: string[] | ((i: number) => string), count: number): unknown {
  const at = (i: number) =>
    typeof prefixOrColours === "function" ? prefixOrColours(i) : prefixOrColours[i];
  const cases: unknown[] = [];
  for (let i = 0; i < count - 1; i++) cases.push(i, at(i));
  return ["match", ["%", ["coalesce", ["id"], 0], count], ...cases, at(count - 1)];
}

/**
 * OSM colour names drawn as the paint they describe: "red" on a building is
 * a red facade, not screen red. Hex values from OSM are used unchanged.
 */
const NAMED_COLOURS: Record<string, string> = {
  red: "#c46a5e",
  maroon: "#93524b",
  orange: "#dea06c",
  yellow: "#e8d48e",
  green: "#9dbb93",
  cyan: "#93c6c9",
  blue: "#86a2c4",
  purple: "#a691b5",
  pink: "#e2abb4",
  brown: "#a8866d",
  white: "#f4f2ed",
  grey: "#bdbcb8",
  gray: "#bdbcb8",
  black: "#5e5e5e",
};

export const wallImage = (i: number) => `building-wall-${i}`;
export const towerImage = (i: number) => `building-tower-${i}`;

/** Expressions here are built in code, so they are checked by MapLibre at runtime, not by TypeScript. */
const base = (id: string, paint: Record<string, unknown>, filter: unknown) =>
  ({
    id,
    type: "fill-extrusion",
    source: "openmaptiles",
    "source-layer": "building",
    minzoom: RISE_FROM,
    filter,
    paint: {
      "fill-extrusion-opacity": ["interpolate", ["linear"], ["zoom"], RISE_FROM, 0, 15, 1],
      "fill-extrusion-vertical-gradient": true,
      ...paint,
    },
  }) as unknown as FillExtrusionLayerSpecification;

/** Walls with rows of windows, for buildings without a tagged colour. */
const wallsLayer = base(
  BUILDING_WALLS_LAYER,
  {
    "fill-extrusion-pattern": [
      "case",
      [">=", height, TOWER_HEIGHT],
      pickById(towerImage, TOWER_WALLS.length),
      pickById(wallImage, LOW_RISE_WALLS.length),
    ],
    "fill-extrusion-height": rising(height),
    "fill-extrusion-base": rising(minHeight),
  },
  ["all", shown, ["!", hasColour]],
);

/** Buildings with a colour tagged in OSM, painted that colour. */
const paintedLayer = base(
  BUILDING_PAINTED_LAYER,
  {
    "fill-extrusion-color": [
      "match",
      ["downcase", ["to-string", ["get", "colour"]]],
      ...Object.entries(NAMED_COLOURS).flat(),
      ["to-color", ["get", "colour"], "#e9e4da"],
    ],
    "fill-extrusion-height": rising(height),
    "fill-extrusion-base": rising(minHeight),
  },
  ["all", shown, hasColour],
);

/** A thin terrace slab on every building, so roofs read apart from walls. */
const roofsLayer = base(
  BUILDING_ROOFS_LAYER,
  {
    "fill-extrusion-color": pickById(ROOFS, ROOFS.length),
    "fill-extrusion-height": rising(["+", height, ROOF_THICKNESS]),
    "fill-extrusion-base": rising(height),
    "fill-extrusion-vertical-gradient": false,
  },
  shown,
);

const TILE = 32;

/** A wall texture tile: `wall` colour, with `windows` drawn on top. */
export function drawTile(wall: string, windows: (ctx: CanvasRenderingContext2D) => void): ImageData | null {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TILE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, TILE, TILE);
  windows(ctx);
  return ctx.getImageData(0, 0, TILE, TILE);
}

/** Low-rise: one window per tile, with a darker sill line under it. */
export const dayWallTile = (i: number) =>
  drawTile(LOW_RISE_WALLS[i], (ctx) => {
    ctx.fillStyle = "#9aa6ae";
    ctx.fillRect(11, 10, 10, 11);
    ctx.fillStyle = "rgb(0 0 0 / 0.06)";
    ctx.fillRect(9, 21, 14, 2);
  });

/** Towers: a band of glass per floor, split by thin mullions. */
export const dayTowerTile = (i: number) =>
  drawTile(TOWER_WALLS[i], (ctx) => {
    ctx.fillStyle = "#8fa3b4";
    ctx.fillRect(0, 6, TILE, 18);
    ctx.fillStyle = "rgb(255 255 255 / 0.25)";
    ctx.fillRect(0, 6, TILE, 3);
    ctx.fillStyle = TOWER_WALLS[i];
    ctx.fillRect(15, 6, 2, 18);
  });

/**
 * Wall textures, drawn once into small tiles that repeat across each wall:
 * plaster with windows for low-rise, glass bands for towers.
 */
function addBuildingImages(map: MapLibreMap): void {
  const add = (id: string, tile: ImageData | null) => {
    if (tile && !map.hasImage(id)) map.addImage(id, tile, { pixelRatio: 2 });
  };
  LOW_RISE_WALLS.forEach((_, i) => add(wallImage(i), dayWallTile(i)));
  TOWER_WALLS.forEach((_, i) => add(towerImage(i), dayTowerTile(i)));
}

/** Daytime sky: blue overhead, fading to a pale haze where it meets the ground. */
export const SKY: SkySpecification = {
  "sky-color": "#8fbbe8",
  "horizon-color": "#e4eef6",
  "fog-color": "#eef1ef",
  "sky-horizon-blend": 0.5,
  "horizon-fog-blend": 0.6,
  "fog-ground-blend": 0.8,
  "atmosphere-blend": 0,
};

/**
 * Late-morning sun from the south-east, fixed to the map: walls facing it are
 * lit, the others fall into shade, and that shading reads as depth.
 * position = [radial, azimuth°, polar°].
 */
export const SUN: LightSpecification = {
  anchor: "map",
  position: [1.5, 150, 40],
  color: "#fff6e8",
  intensity: 0.45,
};

/**
 * Natural colours for the ground, kept pale so the coloured place markers
 * still stand out. Keys are layer ids in the OpenFreeMap Positron style; any
 * the style doesn't have are skipped.
 */
const GROUND_COLOURS: [layer: string, property: "fill-color" | "line-color" | "background-color", colour: string][] = [
  ["background", "background-color", "#f3f1ea"],
  ["landuse_residential", "fill-color", "#ede9e0"],
  ["park", "fill-color", "#d6e8c9"],
  ["landcover_wood", "fill-color", "#c9dfbb"],
  ["water", "fill-color", "#aacde3"],
  ["waterway", "line-color", "#aacde3"],
];

/**
 * Add the 3D buildings, sun, sky and ground colours. Buildings go under the
 * basemap's first label layer, so street names and our place markers stay on top.
 */
export function add3d(map: MapLibreMap): void {
  for (const [layer, property, colour] of GROUND_COLOURS) {
    if (map.getLayer(layer)) map.setPaintProperty(layer, property, colour);
  }
  map.setLight(SUN);
  if (map.getSource("openmaptiles") && !map.getLayer(BUILDING_WALLS_LAYER)) {
    addBuildingImages(map);
    const firstSymbol = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
    for (const layer of [wallsLayer, paintedLayer, roofsLayer]) map.addLayer(layer, firstSymbol);
  }
  map.setSky(SKY);
}

/** "3D" toggle, styled like MapLibre's own controls. Tilts the camera, or lays it flat and faces north. */
export class TiltControl implements IControl {
  private map: MapLibreMap | null = null;
  private container: HTMLDivElement | null = null;
  private button: HTMLButtonElement | null = null;

  onAdd(map: MapLibreMap): HTMLElement {
    this.map = map;
    const container = document.createElement("div");
    container.className = "maplibregl-ctrl maplibregl-ctrl-group";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "map-tilt-toggle";
    button.textContent = "3D";
    button.setAttribute("aria-label", "3D view");
    button.addEventListener("click", this.toggle);
    container.append(button);
    this.container = container;
    this.button = button;
    map.on("pitchend", this.sync);
    this.sync();
    return container;
  }

  onRemove(): void {
    this.map?.off("pitchend", this.sync);
    this.container?.remove();
    this.container = this.button = this.map = null;
  }

  private tilted(): boolean {
    return (this.map?.getPitch() ?? 0) > 5;
  }

  private readonly toggle = () => {
    const map = this.map;
    if (!map) return;
    const animate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (this.tilted()) map.easeTo({ pitch: 0, bearing: 0, animate });
    else map.easeTo({ pitch: TILT_PITCH, animate });
  };

  private readonly sync = () => {
    const on = this.tilted();
    this.button?.setAttribute("aria-pressed", String(on));
    if (this.button) this.button.title = on ? "Flat map" : "3D view";
  };
}
