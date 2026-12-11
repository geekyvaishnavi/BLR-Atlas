"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import {
  MapLibreMap,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import type { BBox } from "@/lib/api/client";
import type { PlaceFeatureCollection } from "@/lib/api/types";
import type { MapFocus } from "@/lib/map-focus";
import { DEFAULT_VIEW, type MapViewState } from "@/lib/map-view";
import {
  MAP_ATTRIBUTION,
  MAP_STYLE_URL,
  MAPLIBRE_WORKER_URL,
  MIN_ZOOM,
} from "@/lib/map-config";
import {
  CLUSTER_LAYER,
  DISTANCE_SOURCE,
  POINT_LAYER,
  PLACES_SOURCE,
  SELECTED_LAYER,
  SELECTED_SOURCE,
  circleData,
  clusterCountLayer,
  clusterLayer,
  distanceFillLayer,
  distanceLineLayer,
  distanceSource,
  placesSource,
  pointLayer,
  selectedData,
  selectedHaloLayer,
  selectedLayer,
  selectedSource,
  type SelectedPoint,
} from "@/lib/map-layers";

setWorkerUrl(MAPLIBRE_WORKER_URL);

export type MapViewChange = { bbox: BBox; view: MapViewState };

export type MapViewProps = {
  className?: string;
  /** Where to start; read once when the map is created. */
  initialView?: MapViewState;
  /** Draw a circle of this many metres around the map centre. */
  radiusM?: number | null;
  places?: PlaceFeatureCollection | null;
  /** Drawn as its own pin, whatever the filters or clusters. */
  selectedPlace?: SelectedPoint | null;
  /** Move the map here whenever a new focus object arrives. */
  focus?: MapFocus | null;
  /** Called once the map is ready and after every move. */
  onViewChange?: (change: MapViewChange) => void;
  onSelectPlace?: (id: number) => void;
};

/**
 * Browser-only MapLibre map. Load it through <MapViewLoader>, never directly,
 * so maplibre-gl stays out of the server render.
 */
export default function MapView({
  className,
  initialView = DEFAULT_VIEW,
  radiusM = null,
  places = null,
  selectedPlace = null,
  focus = null,
  onViewChange,
  onSelectPlace,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);

  // The map is created once; it calls the latest callbacks through refs.
  const onViewChangeRef = useRef(onViewChange);
  const onSelectPlaceRef = useRef(onSelectPlace);
  const initialViewRef = useRef(initialView);
  const radiusRef = useRef(radiusM);
  useEffect(() => {
    onViewChangeRef.current = onViewChange;
    onSelectPlaceRef.current = onSelectPlace;
    radiusRef.current = radiusM;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = new MapLibreMap({
      container,
      style: MAP_STYLE_URL,
      center: [initialViewRef.current.longitude, initialViewRef.current.latitude],
      zoom: initialViewRef.current.zoom,
      minZoom: MIN_ZOOM,
      // Never collapse: OSM attribution must always be visible.
      attributionControl: { compact: false, customAttribution: MAP_ATTRIBUTION },
    });
    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");

    const reportView = () => {
      const b = map.getBounds();
      const c = map.getCenter();
      onViewChangeRef.current?.({
        bbox: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
        view: { longitude: c.lng, latitude: c.lat, zoom: map.getZoom() },
      });
    };

    // The distance circle follows the centre while the map moves.
    const drawCircle = () => {
      const c = map.getCenter();
      void map
        .getSource<GeoJSONSource>(DISTANCE_SOURCE)
        ?.setData(circleData([c.lng, c.lat], radiusRef.current));
    };

    const onClusterClick = async (e: MapLayerMouseEvent) => {
      const feature = e.features?.[0];
      if (!feature || feature.geometry.type !== "Point") return;
      const source = map.getSource<GeoJSONSource>(PLACES_SOURCE);
      const zoom = await source?.getClusterExpansionZoom(feature.properties.cluster_id as number);
      if (zoom === undefined) return;
      map.easeTo({ center: feature.geometry.coordinates as [number, number], zoom });
    };

    const onPointClick = (e: MapLayerMouseEvent) => {
      const id = Number(e.features?.[0]?.properties.id);
      if (Number.isSafeInteger(id)) onSelectPlaceRef.current?.(id);
    };

    const setPointer = () => (map.getCanvas().style.cursor = "pointer");
    const clearPointer = () => (map.getCanvas().style.cursor = "");

    map.on("load", () => {
      map.addSource(DISTANCE_SOURCE, distanceSource);
      map.addLayer(distanceFillLayer);
      map.addLayer(distanceLineLayer);
      map.addSource(PLACES_SOURCE, placesSource);
      map.addLayer(clusterLayer);
      map.addLayer(clusterCountLayer);
      map.addLayer(pointLayer);
      map.addSource(SELECTED_SOURCE, selectedSource);
      map.addLayer(selectedHaloLayer);
      map.addLayer(selectedLayer);
      for (const layer of [CLUSTER_LAYER, POINT_LAYER, SELECTED_LAYER]) {
        map.on("mouseenter", layer, setPointer);
        map.on("mouseleave", layer, clearPointer);
      }
      map.on("click", CLUSTER_LAYER, onClusterClick);
      map.on("click", POINT_LAYER, onPointClick);
      map.on("moveend", reportView);
      map.on("move", () => radiusRef.current && drawCircle());
      setReady(true);
      reportView();
    });

    // MapLibre only tracks window resizes; the sidebar changes our width too.
    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const source = mapRef.current?.getSource<GeoJSONSource>(PLACES_SOURCE);
    if (!ready || !source || !places) return;
    void source.setData(places as unknown as GeoJSON.FeatureCollection);
  }, [ready, places]);

  useEffect(() => {
    if (!ready) return;
    const source = mapRef.current?.getSource<GeoJSONSource>(SELECTED_SOURCE);
    void source?.setData(selectedData(selectedPlace));
  }, [ready, selectedPlace]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const c = map.getCenter();
    void map.getSource<GeoJSONSource>(DISTANCE_SOURCE)?.setData(circleData([c.lng, c.lat], radiusM));
  }, [ready, radiusM]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !focus) return;
    // Respect reduced-motion settings: jump instead of flying.
    const animate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (focus.kind === "point") {
      map.flyTo({
        center: [focus.longitude, focus.latitude],
        zoom: Math.max(map.getZoom(), focus.zoom),
        animate,
      });
    } else {
      const [west, south, east, north] = focus.bbox;
      map.fitBounds(
        [
          [west, south],
          [east, north],
        ],
        { padding: 40, animate },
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
