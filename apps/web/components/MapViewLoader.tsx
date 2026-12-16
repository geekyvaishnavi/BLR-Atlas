"use client";

import dynamic from "next/dynamic";
import type { MapViewProps } from "./MapView";

/**
 * maplibre-gl needs WebGL and `window`, so it can't render on the server.
 * `ssr: false` leaves it out of the server render and splits its ~1 MB of
 * code into a separate chunk; the placeholder shows until it loads.
 */
const MapViewLoader = dynamic<MapViewProps>(() => import("./MapView"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 flex items-center justify-center bg-zinc-100 dark:bg-zinc-950">
      <span className="text-sm text-zinc-500 dark:text-zinc-400">Loading map…</span>
    </div>
  ),
});

export default MapViewLoader;
