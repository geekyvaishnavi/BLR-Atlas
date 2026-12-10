// MapLibre v6 loads its web worker from a file next to its own module.
// Bundling moves that module, so we serve the worker from public/ instead
// (see setWorkerUrl in components/MapView.tsx). Runs before dev and build.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const dist = dirname(require.resolve("maplibre-gl/package.json")) + "/dist";
const outDir = new URL("../public/maplibre/", import.meta.url).pathname;

mkdirSync(outDir, { recursive: true });
copyFileSync(join(dist, "maplibre-gl-worker.mjs"), join(outDir, "maplibre-gl-worker.mjs"));
