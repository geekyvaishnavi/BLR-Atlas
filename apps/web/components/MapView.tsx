"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import {
  MapLibreMap,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type GeoJSONSource,
  type IControl,
  type MapLayerMouseEvent,
  type PaddingOptions,
} from "maplibre-gl";
import type { BBox } from "@/lib/api/client";
import type { PlaceFeatureCollection, TreeFeatureCollection } from "@/lib/api/types";
import { CATEGORIES } from "@/lib/categories";
import { addMarkerImages } from "@/lib/map-markers";
import { MAX_PITCH, TiltControl, add3d } from "@/lib/map-3d";
import { INTRO_DURATION_MS, introStart, takeIntro } from "@/lib/map-intro";
import { NightControl } from "@/lib/map-night";
import { TREES_SOURCE, addTrees, treeShapes } from "@/lib/map-trees";
import type { MapFocus } from "@/lib/map-focus";
import { DEFAULT_VIEW, type MapViewState } from "@/lib/map-view";
import {
  MAP_ATTRIBUTION,
  MAP_STYLE_URL,
  MAPLIBRE_WORKER_URL,
  MIN_ZOOM,
} from "@/lib/map-config";
import {
  DISTANCE_SOURCE,
  DOT_HIT_LAYER,
  POINT_LAYER,
  PLACES_SOURCE,
  SELECTED_HALO_LAYER,
  SELECTED_LAYER,
  SELECTED_SOURCE,
  USER_LOCATION_SOURCE,
  circleData,
  distanceFillLayer,
  distanceLineLayer,
  distanceSource,
  dotHitLayer,
  dotLayer,
  hoverLayer,
  placesSource,
  pointLayer,
  selectedData,
  selectedHaloLayer,
  selectedLayer,
  selectedSource,
  userAccuracyLayer,
  userDotLayer,
  userLocationData,
  userLocationSource,
  type SelectedPoint,
  type UserPoint,
} from "@/lib/map-layers";

setWorkerUrl(MAPLIBRE_WORKER_URL);

export type MapViewChange = { bbox: BBox; view: MapViewState };

export type MapViewProps = {
  className?: string;
  /** Where to start; read once when the map is created. */
  initialView?: MapViewState;
  /** May the map fly in on a first visit? Only when the link doesn't name a view or place. */
  intro?: boolean;
  /** Draw a circle of this many metres around `radiusCentre`, or the map centre. */
  radiusM?: number | null;
  /**
   * [longitude, latitude] to keep the circle fixed on (e.g. your location).
   * When it or the radius changes, the map fits the circle. Null: the circle
   * follows the map centre.
   */
  radiusCentre?: [number, number] | null;
  /** Your location, drawn as a dot with an accuracy halo. */
  userLocation?: UserPoint | null;
  places?: PlaceFeatureCollection | null;
  /** OSM trees in view, drawn in 3D when zoomed in. */
  trees?: TreeFeatureCollection | null;
  /** Drawn as its own pin, whatever the filters or the loaded area. */
  selectedPlace?: SelectedPoint | null;
  /** Move the map here whenever a new focus object arrives. */
  focus?: MapFocus | null;
  /** Called once the map is ready and after every move. */
  onViewChange?: (change: MapViewChange) => void;
  onSelectPlace?: (id: number) => void;
  /** "Show my location" button: shown when given. */
  onLocate?: () => void;
  /** The location is being looked up (the button pulses). */
  locating?: boolean;
};

/**
 * Browser-only MapLibre map. Load it through <MapViewLoader>, never directly,
 * so maplibre-gl stays out of the server render.
 */
export default function MapView({
  className,
  initialView = DEFAULT_VIEW,
  intro = false,
  radiusM = null,
  radiusCentre = null,
  userLocation = null,
  places = null,
  trees = null,
  selectedPlace = null,
  focus = null,
  onViewChange,
  onSelectPlace,
  onLocate,
  locating = false,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);

  // The map is created once; it calls the latest callbacks through refs.
  const onViewChangeRef = useRef(onViewChange);
  const onSelectPlaceRef = useRef(onSelectPlace);
  const onLocateRef = useRef(onLocate);
  const locateControlRef = useRef<LocateControl | null>(null);
  const initialViewRef = useRef(initialView);
  const introRef = useRef(intro);
  // Decided once per mount: effects may run twice in development, and the
  // first run already marks the fly-in as seen.
  const flyInRef = useRef<boolean | null>(null);
  const radiusRef = useRef(radiusM);
  const fixedCentreRef = useRef(radiusCentre !== null);
  const detailsOpenRef = useRef(selectedPlace !== null);
  useEffect(() => {
    onViewChangeRef.current = onViewChange;
    onSelectPlaceRef.current = onSelectPlace;
    onLocateRef.current = onLocate;
    radiusRef.current = radiusM;
    fixedCentreRef.current = radiusCentre !== null;
    detailsOpenRef.current = selectedPlace !== null;
  });
  const [centreLng, centreLat] = radiusCentre ?? [null, null];

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const target = initialViewRef.current;
    flyInRef.current ??= introRef.current && takeIntro();
    const flyIn = flyInRef.current;
    const start = flyIn ? introStart(target) : target;
    const map = new MapLibreMap({
      container,
      style: MAP_STYLE_URL,
      center: [start.longitude, start.latitude],
      zoom: start.zoom,
      minZoom: MIN_ZOOM,
      // Opens tilted (unless the link says otherwise): buildings stand up as
      // you zoom in. The 3D button lays it flat.
      bearing: start.bearing,
      pitch: start.pitch,
      maxPitch: MAX_PITCH,
      // Never collapse: OSM attribution must always be visible.
      attributionControl: { compact: false, customAttribution: MAP_ATTRIBUTION },
    });
    mapRef.current = map;
    // The compass shows rotation and tilt; clicking it faces north again.
    map.addControl(new NavigationControl({ visualizePitch: true }), "bottom-right");
    map.addControl(new TiltControl(), "bottom-right");
    const nightControl = new NightControl();
    map.addControl(nightControl, "bottom-right");
    // Bottom corners stack upwards: added later, sits above the zoom buttons.
    const locateControl = new LocateControl(() => onLocateRef.current?.());
    locateControlRef.current = locateControl;
    map.addControl(locateControl, "bottom-right");

    const reportView = () => {
      const b = map.getBounds();
      const c = map.getCenter();
      onViewChangeRef.current?.({
        bbox: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
        view: {
          longitude: c.lng,
          latitude: c.lat,
          zoom: map.getZoom(),
          bearing: map.getBearing(),
          pitch: map.getPitch(),
        },
      });
    };

    // The distance circle follows the centre while the map moves.
    const drawCircle = () => {
      const c = map.getCenter();
      void map
        .getSource<GeoJSONSource>(DISTANCE_SOURCE)
        ?.setData(circleData([c.lng, c.lat], radiusRef.current));
    };

    const onPointClick = (e: MapLayerMouseEvent) => {
      const id = Number(e.features?.[0]?.properties.id);
      if (Number.isSafeInteger(id)) onSelectPlaceRef.current?.(id);
    };

    const setPointer = () => (map.getCanvas().style.cursor = "pointer");
    const clearPointer = () => (map.getCanvas().style.cursor = "");

    // Hovering a point shows its name and category, so the map can be read
    // without opening every place. Mouse only: on touch a tap selects.
    const tooltip = new Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 14,
      maxWidth: "260px",
      className: "place-tooltip",
    });
    let hoveredId: string | number | null = null;
    const setHover = (id: string | number | null) => {
      if (hoveredId !== null) map.setFeatureState({ source: PLACES_SOURCE, id: hoveredId }, { hover: false });
      hoveredId = id;
      if (id !== null) map.setFeatureState({ source: PLACES_SOURCE, id }, { hover: true });
    };
    const showTooltip = (e: MapLayerMouseEvent) => {
      const feature = e.features?.[0];
      if (!feature || feature.geometry.type !== "Point") return;
      if (feature.properties.id === hoveredId) return;
      setHover(feature.properties.id);
      const category = CATEGORIES.find((c) => c.id === feature.properties.category);
      const content = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = String(feature.properties.name ?? "");
      content.append(name);
      if (category) {
        const label = document.createElement("span");
        label.textContent = category.label;
        label.style.setProperty("--dot", category.color);
        content.append(label);
      }
      tooltip
        .setLngLat(feature.geometry.coordinates as [number, number])
        .setDOMContent(content)
        .addTo(map);
    };
    const hideTooltip = () => {
      setHover(null);
      tooltip.remove();
    };

    map.on("load", () => {
      add3d(map);
      addTrees(map);
      map.addSource(DISTANCE_SOURCE, distanceSource);
      map.addLayer(distanceFillLayer);
      map.addLayer(distanceLineLayer);
      map.addSource(USER_LOCATION_SOURCE, userLocationSource);
      map.addLayer(userAccuracyLayer);
      addMarkerImages(map);
      map.addSource(PLACES_SOURCE, placesSource);
      map.addLayer(dotLayer);
      map.addLayer(dotHitLayer);
      map.addLayer(hoverLayer);
      map.addLayer(pointLayer);
      map.addSource(SELECTED_SOURCE, selectedSource);
      map.addLayer(selectedHaloLayer);
      map.addLayer(selectedLayer);
      map.addLayer(userDotLayer);
      // Dots (zoomed out) and badges (close up) act the same: hover names, click opens.
      const placeLayers = [DOT_HIT_LAYER, POINT_LAYER];
      for (const layer of [...placeLayers, SELECTED_LAYER]) {
        map.on("mouseenter", layer, setPointer);
        map.on("mouseleave", layer, clearPointer);
      }
      const hover = window.matchMedia("(hover: hover)").matches;
      for (const layer of placeLayers) {
        map.on("click", layer, onPointClick);
        if (hover) {
          map.on("mousemove", layer, showTooltip);
          map.on("mouseleave", layer, hideTooltip);
        }
      }
      if (hover) map.on("movestart", hideTooltip);
      map.on("moveend", reportView);
      map.on("move", () => radiusRef.current && !fixedCentreRef.current && drawCircle());
      nightControl.start();
      setReady(true);
      reportView();
      if (flyIn) {
        map.flyTo({
          center: [target.longitude, target.latitude],
          zoom: target.zoom,
          bearing: target.bearing,
          pitch: target.pitch,
          duration: INTRO_DURATION_MS,
          curve: 1.2,
        });
      }
    });

    // MapLibre only tracks window resizes; the sidebar changes our width too.
    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      locateControlRef.current = null;
    };
  }, []);

  useEffect(() => {
    const source = mapRef.current?.getSource<GeoJSONSource>(TREES_SOURCE);
    if (!ready || !source || !trees) return;
    void source.setData(treeShapes(trees));
  }, [ready, trees]);

  useEffect(() => {
    const source = mapRef.current?.getSource<GeoJSONSource>(PLACES_SOURCE);
    if (!ready || !source || !places) return;
    void source.setData(places as unknown as GeoJSON.FeatureCollection);
  }, [ready, places]);

  const droppedIdRef = useRef<number | null>(null);
  const cancelDropRef = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    void map.getSource<GeoJSONSource>(SELECTED_SOURCE)?.setData(selectedData(selectedPlace));
    // Drop the pin in when a different place is chosen, not on every update
    // (the same place updates as its details load; that mustn't cut the drop short).
    const id = selectedPlace?.id ?? null;
    if (id === droppedIdRef.current) return;
    droppedIdRef.current = id;
    cancelDropRef.current?.();
    cancelDropRef.current = id !== null ? dropPin(map) : undefined;
  }, [ready, selectedPlace]);
  useEffect(() => () => cancelDropRef.current?.(), []);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const c = map.getCenter();
    const centre: [number, number] =
      centreLng !== null && centreLat !== null ? [centreLng, centreLat] : [c.lng, c.lat];
    const circle = circleData(centre, radiusM);
    void map.getSource<GeoJSONSource>(DISTANCE_SOURCE)?.setData(circle);

    // A fixed circle (around you or the open place) may be off screen: bring
    // all of it into view, clear of the details panel.
    if (centreLng === null || !radiusM) return;
    const ring = (circle.features[0].geometry as GeoJSON.Polygon).coordinates[0];
    const lngs = ring.map((p) => p[0]);
    const lats = ring.map((p) => p[1]);
    map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      {
        padding: overlayPadding(detailsOpenRef.current, 40),
        animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      },
    );
  }, [ready, radiusM, centreLng, centreLat]);

  useEffect(() => {
    if (!ready) return;
    const source = mapRef.current?.getSource<GeoJSONSource>(USER_LOCATION_SOURCE);
    void source?.setData(userLocationData(userLocation));
  }, [ready, userLocation]);

  useEffect(() => {
    locateControlRef.current?.setLocating(locating);
  }, [ready, locating]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !focus) return;
    // Respect reduced-motion settings: jump instead of flying.
    const animate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (focus.kind === "point") {
      map.flyTo({
        center: [focus.longitude, focus.latitude],
        zoom: Math.max(map.getZoom(), focus.zoom),
        padding: overlayPadding(focus.withDetails ?? false),
        animate,
      });
    } else {
      const [west, south, east, north] = focus.bbox;
      map.fitBounds(
        [
          [west, south],
          [east, north],
        ],
        { padding: overlayPadding(false, 40), animate },
      );
    }
  }, [ready, focus]);

  // MapLibre's CSS forces `position: relative` on the map element (and wins
  // over Tailwind's layered utilities), so position a wrapper, not the map.
  return (
    <div role="region" aria-label="Map of Bengaluru" className={className}>
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}

/**
 * Map space covered by the floating UI (AtlasShell, DetailPanel, BottomSheet),
 * so a place we move to lands where it can be seen. Approximate on purpose.
 */
const PIN_DROP_MS = 420;
const PIN_DROP_PX = 22;

/**
 * The selected pin drops onto its spot with a small bounce, and its shadow
 * firms up as it lands. Returns a cancel, for the effect's cleanup.
 */
function dropPin(map: MapLibreMap): (() => void) | undefined {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let frame = 0;
  const start = performance.now();
  const set = (t: number) => {
    // easeOutBack: overshoots the ground slightly, then settles.
    const s = 1.6;
    const p = t - 1;
    const eased = 1 + (s + 1) * p * p * p + s * p * p;
    if (map.getLayer(SELECTED_LAYER)) {
      map.setPaintProperty(SELECTED_LAYER, "icon-translate", [0, -PIN_DROP_PX * (1 - eased)]);
      map.setPaintProperty(SELECTED_LAYER, "icon-opacity", Math.min(1, t * 3));
    }
    if (map.getLayer(SELECTED_HALO_LAYER)) map.setPaintProperty(SELECTED_HALO_LAYER, "circle-opacity", 0.25 * t);
  };
  const step = (now: number) => {
    // The first frame's timestamp can predate `start` slightly.
    const t = Math.min(1, Math.max(0, (now - start) / PIN_DROP_MS));
    set(t);
    if (t < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return () => {
    cancelAnimationFrame(frame);
    try {
      set(1);
    } catch {
      // The map was already removed (unmount): nothing left to settle.
    }
  };
}

function overlayPadding(withDetails: boolean, extra = 0): PaddingOptions {
  const desktop = window.matchMedia("(min-width: 48rem)").matches;
  const pad = desktop
    ? { top: 60, right: withDetails ? 408 : 0, bottom: 0, left: 0 }
    : { top: 112, right: 0, bottom: withDetails ? Math.round(window.innerHeight * 0.45) : 0, left: 0 };
  return {
    top: pad.top + extra,
    right: pad.right + extra,
    bottom: pad.bottom + extra,
    left: pad.left + extra,
  };
}

/** "Show my location" button, styled like MapLibre's own controls. */
class LocateControl implements IControl {
  private readonly onClick: () => void;
  private container: HTMLDivElement | null = null;
  private button: HTMLButtonElement | null = null;

  constructor(onClick: () => void) {
    this.onClick = onClick;
  }

  onAdd(): HTMLElement {
    const container = document.createElement("div");
    container.className = "maplibregl-ctrl maplibregl-ctrl-group";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "maplibregl-ctrl-geolocate";
    button.title = "Show my location";
    button.setAttribute("aria-label", "Show my location");
    const icon = document.createElement("span");
    icon.className = "maplibregl-ctrl-icon";
    icon.setAttribute("aria-hidden", "true");
    button.append(icon);
    button.addEventListener("click", this.onClick);
    container.append(button);
    this.container = container;
    this.button = button;
    return container;
  }

  onRemove(): void {
    this.container?.remove();
    this.container = null;
    this.button = null;
  }

  setLocating(locating: boolean): void {
    this.button?.classList.toggle("maplibregl-ctrl-geolocate-waiting", locating);
    this.button?.setAttribute("aria-busy", String(locating));
  }
}
