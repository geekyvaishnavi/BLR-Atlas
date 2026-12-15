import type {
  CircleLayerSpecification,
  IControl,
  LightSpecification,
  MapLibreMap,
  SkySpecification,
} from "maplibre-gl";
import {
  BUILDING_PAINTED_LAYER,
  BUILDING_ROOFS_LAYER,
  LOW_RISE_WALLS,
  TOWER_WALLS,
  dayTowerTile,
  dayWallTile,
  drawTile,
  pickById,
  towerImage,
  wallImage,
} from "./map-3d";
import { HILLSHADE_LAYER, applyDaylight, phaseAt, type Phase } from "./map-daylight";
import { DOT_LAYER, PLACES_SOURCE, categoryColor } from "./map-layers";
import { TREE_CROWN_LAYER, TREE_TRUNK_LAYER, crownColour } from "./map-trees";

const NIGHT_GREENS = {
  broadleaved: ["#1d2d22", "#203325", "#1a291f", "#233827"],
  needleleaved: ["#16251b", "#192a1e", "#142219", "#1c2e21"],
  palm: ["#24361f", "#283b22", "#21321c", "#2c4026"],
};

/*
 * Night mode: the same map after dark. The basemap is recoloured in place,
 * building windows light up, and places glow in their category colour.
 * Nothing here says anything about a real building: which windows are lit
 * is picked from the building's id, like its daytime shade.
 *
 * Every paint value night mode changes is saved first, and put back exactly
 * when switching back to day.
 *
 * By default the map follows Bengaluru's real sky: night after dusk, day from
 * dawn. Pressing the button overrides that until the next sunrise or sunset.
 */

const BASEMAP_SOURCE = "openmaptiles";
const GLOW_LAYER = "place-glow";
const STORAGE_KEY = "blr-atlas:night-choice";
const TICK_MS = 60_000;

const NIGHT_SKY: SkySpecification = {
  "sky-color": "#0b1528",
  "horizon-color": "#22304d",
  "fog-color": "#121a28",
  "sky-horizon-blend": 0.6,
  "horizon-fog-blend": 0.7,
  "fog-ground-blend": 0.85,
  "atmosphere-blend": 0,
};

/** Moonlight: dim and cool, from the south-west, so walls still read as 3D. */
const MOON: LightSpecification = {
  anchor: "map",
  position: [1.5, 220, 50],
  color: "#a9b8dc",
  intensity: 0.3,
};

const GROUND = "#0f1620";
const WATER = "#0c2234";

/** Night colour for a basemap fill or line layer, by what its id says it is. */
function nightColour(id: string, type: "fill" | "line"): string {
  if (/water/.test(id)) return WATER;
  if (type === "fill") {
    if (/park/.test(id)) return "#13241a";
    if (/wood|grass|landcover/.test(id)) return "#12201a";
    if (/residential|landuse/.test(id)) return "#141b25";
    if (/building/.test(id)) return "#1b222c";
    if (/pier/.test(id)) return GROUND;
    return "#161d27";
  }
  if (/casing/.test(id)) return "#090d13";
  if (/dashline/.test(id)) return "#161c24";
  if (/rail/.test(id)) return "#2c333d";
  if (/boundary/.test(id)) return "#3a4250";
  // Big roads in the warm orange of sodium street lights; small ones barely there.
  if (/motorway/.test(id)) return /subtle/.test(id) ? "#4a3d28" : "#9a7440";
  if (/major/.test(id)) return /subtle/.test(id) ? "#3d3426" : "#77623d";
  if (/pier/.test(id)) return GROUND;
  if (/minor/.test(id)) return "#2a313b";
  return "#232a33";
}

const NIGHT_PAINTED = ["#3a3632", "#34373c", "#3b3a36", "#30343a"];
const NIGHT_ROOFS = ["#20252d", "#1d2229", "#23272e", "#1b2027"];
const NIGHT_LOW_RISE = ["#2c2a28", "#2a2826", "#2e2d2b", "#292a2b", "#2d2a27", "#2b2a25", "#282b27"];
const NIGHT_TOWER = ["#22272d", "#1f262e", "#25262a"];
const LAMP = "#ffcf7a";
const DARK_WINDOW = "#161b22";

/** Low-rise at night: about two houses in three have a light on. */
const nightWallTile = (i: number) =>
  drawTile(NIGHT_LOW_RISE[i % NIGHT_LOW_RISE.length], (ctx) => {
    ctx.fillStyle = i % 3 === 0 ? DARK_WINDOW : LAMP;
    ctx.fillRect(11, 10, 10, 11);
  });

/** Towers at night: the floor band lit in parts, like offices with some lights left on. */
const nightTowerTile = (i: number) =>
  drawTile(NIGHT_TOWER[i % NIGHT_TOWER.length], (ctx) => {
    ctx.fillStyle = DARK_WINDOW;
    ctx.fillRect(0, 6, 32, 18);
    ctx.fillStyle = i === 1 ? "#cfe3ff" : LAMP;
    if (i !== 2) ctx.fillRect(0, 6, 15, 18);
    ctx.fillRect(17, 6, 15, 18);
    ctx.fillStyle = NIGHT_TOWER[i % NIGHT_TOWER.length];
    ctx.fillRect(15, 6, 2, 18);
  });

const glowLayer: CircleLayerSpecification = {
  id: GLOW_LAYER,
  type: "circle",
  source: PLACES_SOURCE,
  layout: { visibility: "none" },
  paint: {
    "circle-color": categoryColor,
    "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 5, 13, 11, 16, 22],
    "circle-blur": 1,
    "circle-opacity": 0.55,
  },
};

type PaintProperty = Parameters<MapLibreMap["setPaintProperty"]>[1];
type PaintValue = Parameters<MapLibreMap["setPaintProperty"]>[2];
type Saved = Map<string, { layer: string; property: PaintProperty; value: PaintValue }>;
const savedPaint = new WeakMap<MapLibreMap, Saved>();

/** Values built in code (expressions) are checked by MapLibre at runtime, not by TypeScript. */
function setPaint(map: MapLibreMap, saved: Saved, layer: string, property: PaintProperty, value: unknown) {
  const key = `${layer}\u0000${property}`;
  if (!saved.has(key)) saved.set(key, { layer, property, value: map.getPaintProperty(layer, property) });
  map.setPaintProperty(layer, property, value as PaintValue);
}

function updateTiles(map: MapLibreMap, night: boolean) {
  const update = (id: string, tile: ImageData | null) => {
    if (tile && map.hasImage(id)) map.updateImage(id, tile);
  };
  LOW_RISE_WALLS.forEach((_, i) => update(wallImage(i), night ? nightWallTile(i) : dayWallTile(i)));
  TOWER_WALLS.forEach((_, i) => update(towerImage(i), night ? nightTowerTile(i) : dayTowerTile(i)));
}

/** Switch the map to night, or back to day. Call after the style (and places layers) loaded. */
export function setNight(map: MapLibreMap, night: boolean): void {
  if (!night) {
    savedPaint.get(map)?.forEach(({ layer, property, value }) => {
      if (map.getLayer(layer)) map.setPaintProperty(layer, property, value);
    });
    savedPaint.delete(map);
    applyDaylight(map);
    updateTiles(map, false);
    if (map.getLayer(GLOW_LAYER)) map.setLayoutProperty(GLOW_LAYER, "visibility", "none");
    return;
  }

  const saved: Saved = savedPaint.get(map) ?? new Map();
  savedPaint.set(map, saved);
  for (const layer of map.getStyle().layers) {
    if (layer.type === "background") setPaint(map, saved, layer.id, "background-color", GROUND);
    if (!("source" in layer) || layer.source !== BASEMAP_SOURCE) continue;
    if (layer.type === "fill") {
      setPaint(map, saved, layer.id, "fill-color", nightColour(layer.id, "fill"));
      if (map.getPaintProperty(layer.id, "fill-outline-color") !== undefined)
        setPaint(map, saved, layer.id, "fill-outline-color", "#232b36");
    } else if (layer.type === "line") {
      setPaint(map, saved, layer.id, "line-color", nightColour(layer.id, "line"));
    } else if (layer.type === "symbol") {
      setPaint(map, saved, layer.id, "text-color", /water/.test(layer.id) ? "#7f9ec6" : "#c3cad4");
      setPaint(map, saved, layer.id, "text-halo-color", "rgba(12, 17, 25, 0.85)");
    }
  }
  if (map.getLayer(BUILDING_PAINTED_LAYER))
    setPaint(map, saved, BUILDING_PAINTED_LAYER, "fill-extrusion-color", pickById(NIGHT_PAINTED, NIGHT_PAINTED.length));
  if (map.getLayer(BUILDING_ROOFS_LAYER))
    setPaint(map, saved, BUILDING_ROOFS_LAYER, "fill-extrusion-color", pickById(NIGHT_ROOFS, NIGHT_ROOFS.length));
  if (map.getLayer(HILLSHADE_LAYER)) {
    setPaint(map, saved, HILLSHADE_LAYER, "hillshade-shadow-color", "rgba(0, 0, 0, 0.6)");
    setPaint(map, saved, HILLSHADE_LAYER, "hillshade-highlight-color", "rgba(120, 140, 190, 0.12)");
    setPaint(map, saved, HILLSHADE_LAYER, "hillshade-accent-color", "rgba(0, 0, 0, 0.3)");
    setPaint(map, saved, HILLSHADE_LAYER, "hillshade-illumination-direction", 220);
  }
  if (map.getLayer(TREE_CROWN_LAYER))
    setPaint(map, saved, TREE_CROWN_LAYER, "fill-extrusion-color", crownColour(NIGHT_GREENS));
  if (map.getLayer(TREE_TRUNK_LAYER)) setPaint(map, saved, TREE_TRUNK_LAYER, "fill-extrusion-color", "#2a241f");
  updateTiles(map, true);
  map.setLight(MOON);
  map.setSky(NIGHT_SKY);

  if (map.getSource(PLACES_SOURCE)) {
    if (!map.getLayer(GLOW_LAYER)) map.addLayer(glowLayer, map.getLayer(DOT_LAYER) ? DOT_LAYER : undefined);
    map.setLayoutProperty(GLOW_LAYER, "visibility", "visible");
  }
}

type Choice = { night: boolean; phase: Phase };

/** The visitor's own choice, if made during the current day or night. */
function storedChoice(phase: Phase): boolean | null {
  try {
    const choice = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Choice | null;
    return choice && choice.phase === phase && typeof choice.night === "boolean" ? choice.night : null;
  } catch {
    return null;
  }
}

function storeChoice(choice: Choice | null) {
  try {
    if (choice) localStorage.setItem(STORAGE_KEY, JSON.stringify(choice));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage blocked: the choice still applies, it just isn't remembered.
  }
}

const MOON_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/></svg>';

/**
 * Night mode toggle, styled like MapLibre's own controls. Follows the real
 * sky unless pressed; also keeps the day's light moving with the sun. Call
 * `start()` once the map's own layers are added.
 */
export class NightControl implements IControl {
  private map: MapLibreMap | null = null;
  private container: HTMLDivElement | null = null;
  private button: HTMLButtonElement | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private night = false;

  onAdd(map: MapLibreMap): HTMLElement {
    this.map = map;
    const container = document.createElement("div");
    container.className = "maplibregl-ctrl maplibregl-ctrl-group";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "map-night-toggle";
    button.innerHTML = MOON_ICON;
    button.setAttribute("aria-label", "Night mode");
    button.addEventListener("click", this.toggle);
    container.append(button);
    this.container = container;
    this.button = button;
    this.sync();
    return container;
  }

  onRemove(): void {
    clearInterval(this.timer);
    this.container?.remove();
    this.container = this.button = this.map = null;
  }

  /** Apply the right time of day now, and keep it right every minute. */
  start(): void {
    this.tick();
    clearInterval(this.timer);
    this.timer = setInterval(this.tick, TICK_MS);
  }

  private readonly tick = () => {
    const map = this.map;
    if (!map) return;
    const phase = phaseAt(new Date());
    const night = storedChoice(phase) ?? phase === "night";
    if (night !== this.night) this.set(night);
    else if (!night) applyDaylight(map); // the sun has moved on
  };

  private readonly toggle = () => {
    const phase = phaseAt(new Date());
    const night = !this.night;
    // Choosing what the sky would show anyway just goes back to following it.
    storeChoice(night === (phase === "night") ? null : { night, phase });
    this.set(night);
  };

  private set(night: boolean) {
    if (!this.map) return;
    this.night = night;
    setNight(this.map, night);
    this.sync();
  }

  private sync() {
    this.button?.setAttribute("aria-pressed", String(this.night));
    if (this.button) this.button.title = this.night ? "Day mode" : "Night mode";
  }
}
