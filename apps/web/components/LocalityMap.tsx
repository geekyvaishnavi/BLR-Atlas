"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";
import { MapLibreMap, NavigationControl, setWorkerUrl, type ExpressionSpecification } from "maplibre-gl";
import { useRouter } from "next/navigation";
import type { BBox } from "@/lib/api/client";
import type { LocalityDetail, PlaceFeatureCollection } from "@/lib/api/types";
import { CATEGORIES } from "@/lib/categories";
import { MAP_ATTRIBUTION, MAP_STYLE_URL, MAPLIBRE_WORKER_URL, MIN_ZOOM } from "@/lib/map-config";
import { placeOnMapHref } from "@/lib/locality-links";
import { MAX_PITCH, TILT_PITCH, TiltControl, add3d } from "@/lib/map-3d";

setWorkerUrl(MAPLIBRE_WORKER_URL);

export type LocalityMapProps = {
  area: LocalityDetail["area"];
  approximate: boolean;
  bbox: BBox;
  places: PlaceFeatureCollection;
};

const AREA_COLOR = "#0f766e";
/** For a category the app doesn't know (shouldn't happen, but never draw nothing). */
const FALLBACK_COLOR = "#52525b";

const categoryColor: ExpressionSpecification = [
  "match",
  ["get", "category"],
  ...CATEGORIES.flatMap((c) => [c.id, c.color]),
  FALLBACK_COLOR,
] as unknown as ExpressionSpecification;

/**
 * A small, self-contained map for a locality page, in 3D like the main map:
 * its area and every place assigned to it, coloured by category. An approximate area is drawn dashed,
 * matching the "approximate" note on the page. Clicking a place opens it on
 * the main map.
 */
export default function LocalityMap({ area, approximate, bbox, places }: LocalityMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  // The map is built once; later renders only refresh what it reads.
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const map = new MapLibreMap({
      container,
      style: MAP_STYLE_URL,
      bounds: bbox,
      // Tilted like the main map, so the neighbourhood's buildings stand up.
      // (Fitting the bounds sets the camera, so the tilt goes here too.)
      fitBoundsOptions: { padding: 24, pitch: TILT_PITCH },
      pitch: TILT_PITCH,
      maxPitch: MAX_PITCH,
      minZoom: MIN_ZOOM,
      // Never collapse: OSM attribution must always be visible.
      attributionControl: { compact: false, customAttribution: MAP_ATTRIBUTION },
    });
    map.addControl(new NavigationControl({ visualizePitch: true }), "bottom-right");
    map.addControl(new TiltControl(), "bottom-right");

    map.on("load", () => {
      add3d(map);
      map.addSource("area", { type: "geojson", data: { type: "Feature", geometry: area, properties: {} } });
      map.addSource("places", { type: "geojson", data: places });
      map.addLayer({
        id: "area-fill",
        type: "fill",
        source: "area",
        paint: { "fill-color": AREA_COLOR, "fill-opacity": 0.06 },
      });
      map.addLayer({
        id: "area-line",
        type: "line",
        source: "area",
        paint: {
          "line-color": AREA_COLOR,
          "line-width": 2,
          ...(approximate ? { "line-dasharray": [2, 2] } : {}),
        },
      });
      map.addLayer({
        id: "places",
        type: "circle",
        source: "places",
        paint: {
          "circle-color": categoryColor,
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 3, 16, 6],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 1,
        },
      });
    });

    map.on("mouseenter", "places", () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", "places", () => (map.getCanvas().style.cursor = ""));
    map.on("click", "places", (e) => {
      const feature = e.features?.[0];
      if (!feature || feature.geometry.type !== "Point") return;
      const [longitude, latitude] = feature.geometry.coordinates;
      routerRef.current.push(placeOnMapHref(Number(feature.id), longitude, latitude));
    });

    return () => map.remove();
  }, [area, approximate, bbox, places]);

  // MapLibre sets `position: relative` on its container, so the sizing lives on a wrapper.
  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="size-full" />
    </div>
  );
}
