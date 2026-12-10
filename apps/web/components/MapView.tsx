"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import { MapLibreMap, NavigationControl, setWorkerUrl } from "maplibre-gl";
import {
  BENGALURU_CENTER,
  DEFAULT_ZOOM,
  MAP_ATTRIBUTION,
  MAP_STYLE_URL,
  MAPLIBRE_WORKER_URL,
  MIN_ZOOM,
} from "@/lib/map-config";

setWorkerUrl(MAPLIBRE_WORKER_URL);

type MapViewProps = {
  className?: string;
};

/**
 * Browser-only MapLibre map. Load it through <MapViewLoader>, never directly,
 * so maplibre-gl stays out of the server render.
 */
export default function MapView({ className }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = new MapLibreMap({
      container,
      style: MAP_STYLE_URL,
      center: BENGALURU_CENTER,
      zoom: DEFAULT_ZOOM,
      minZoom: MIN_ZOOM,
      // Never collapse: OSM attribution must always be visible.
      attributionControl: { compact: false, customAttribution: MAP_ATTRIBUTION },
    });
    map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");

    // MapLibre only tracks window resizes; the sidebar changes our width too.
    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      map.remove();
    };
  }, []);

  // MapLibre's CSS forces `position: relative` on the map element (and wins
  // over Tailwind's layered utilities), so position a wrapper, not the map.
  return (
    <div role="region" aria-label="Map of Bengaluru" className={className}>
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
