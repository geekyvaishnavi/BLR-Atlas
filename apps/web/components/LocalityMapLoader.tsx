"use client";

import dynamic from "next/dynamic";
import type { LocalityMapProps } from "./LocalityMap";

/** maplibre-gl needs WebGL and `window`; see MapViewLoader. */
const LocalityMapLoader = dynamic<LocalityMapProps>(() => import("./LocalityMap"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 flex items-center justify-center bg-zinc-100 dark:bg-zinc-950">
      <span className="text-sm text-zinc-500 dark:text-zinc-400">Loading map…</span>
    </div>
  ),
});

export default LocalityMapLoader;
