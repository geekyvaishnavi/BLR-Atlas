import type { Map as MapLibreMap } from "maplibre-gl";
import { ICON_PATHS } from "@/components/Icon";
import { CATEGORIES } from "./categories";

/**
 * Marker artwork, drawn once on a canvas when the map loads and registered
 * as map images: a round badge per category for places, and a teardrop pin
 * for the selected place. Both carry the category's icon in white, so the
 * map reads at a glance even where colours sit close.
 *
 * Browser-only (uses canvas); called from MapView.
 */

/** Drawn at 2× so markers stay crisp on high-density screens. */
const PIXEL_RATIO = 2;

/** For a category the app doesn't know (shouldn't happen, but never draw nothing). */
export const MARKER_FALLBACK_COLOR = "#52525b";
const FALLBACK_ICON = ICON_PATHS.pin;

export const markerImageId = (category: string) => `marker-${category}`;
export const pinImageId = (category: string) => `pin-${category}`;
export const MARKER_FALLBACK = markerImageId("default");
export const PIN_FALLBACK = pinImageId("default");

/** Marker size in CSS pixels, and where its centre sits (for the tooltip offset). */
export const MARKER_SIZE = 32;
/** Pin size in CSS pixels; its tip is at the bottom centre. */
export const PIN_SIZE = { width: 40, height: 50 };

/** Add every marker and pin image to the map. Safe to call once per style load. */
export function addMarkerImages(map: MapLibreMap): void {
  const entries: [string, string, readonly string[]][] = [
    ...CATEGORIES.map((c) => [c.id, c.color, ICON_PATHS[c.icon]] as [string, string, readonly string[]]),
    ["default", MARKER_FALLBACK_COLOR, FALLBACK_ICON],
  ];
  for (const [id, color, icon] of entries) {
    if (!map.hasImage(markerImageId(id))) {
      map.addImage(markerImageId(id), drawMarker(color, icon), { pixelRatio: PIXEL_RATIO });
    }
    if (!map.hasImage(pinImageId(id))) {
      map.addImage(pinImageId(id), drawPin(color, icon), { pixelRatio: PIXEL_RATIO });
    }
  }
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width * PIXEL_RATIO;
  canvas.height = height * PIXEL_RATIO;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available");
  ctx.scale(PIXEL_RATIO, PIXEL_RATIO);
  return { canvas, ctx };
}

function drawIcon(
  ctx: CanvasRenderingContext2D,
  paths: readonly string[],
  cx: number,
  cy: number,
  size: number,
) {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const d of paths) ctx.stroke(new Path2D(d));
  ctx.restore();
}

function softShadow(ctx: CanvasRenderingContext2D) {
  ctx.shadowColor = "rgba(15, 23, 42, 0.30)";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
}

function noShadow(ctx: CanvasRenderingContext2D) {
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
}

/** Round badge: white ring, category colour, white icon. */
function drawMarker(color: string, icon: readonly string[]): ImageData {
  const size = MARKER_SIZE;
  const { ctx } = makeCanvas(size, size);
  const c = size / 2;
  const outer = 12;

  softShadow(ctx);
  ctx.beginPath();
  ctx.arc(c, c - 1, outer, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  noShadow(ctx);

  ctx.beginPath();
  ctx.arc(c, c - 1, outer - 2, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();

  drawIcon(ctx, icon, c, c - 1, 12);
  return ctx.getImageData(0, 0, size * PIXEL_RATIO, size * PIXEL_RATIO);
}

/** Teardrop pin for the selected place, tip at the bottom centre. */
function drawPin(color: string, icon: readonly string[]): ImageData {
  const { width, height } = PIN_SIZE;
  const { ctx } = makeCanvas(width, height);
  const cx = width / 2;
  const cy = 18;
  const r = 15;
  const tipY = height - 3;

  // Two tangents from the tip meet the circle; the arc closes the top.
  const shape = new Path2D();
  const angle = Math.acos(r / (tipY - cy));
  shape.moveTo(cx, tipY);
  shape.arc(cx, cy, r, Math.PI / 2 + angle, Math.PI / 2 - angle);
  shape.closePath();

  softShadow(ctx);
  ctx.fillStyle = color;
  ctx.fill(shape);
  noShadow(ctx);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.5;
  ctx.lineJoin = "round";
  ctx.stroke(shape);

  drawIcon(ctx, icon, cx, cy, 15);
  return ctx.getImageData(0, 0, width * PIXEL_RATIO, height * PIXEL_RATIO);
}
