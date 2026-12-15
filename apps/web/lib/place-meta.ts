import type { PlaceDetail } from "./api/types";
import { subcategoryLabel } from "./place-format";

/**
 * One line about a place for page descriptions and link previews, from its
 * stored fields only, e.g. "Parks · Cubbon Park Road, Bengaluru".
 */
export function placeSummary(place: PlaceDetail): string {
  const kind = [place.category_label, subcategoryLabel(place.subcategory)].filter(Boolean).join(", ");
  const where = place.address ?? (place.locality ? `${place.locality}, Bengaluru` : "Bengaluru");
  return `${kind} · ${where}`;
}

/** Where a place's own page lives. */
export function placeHref(id: number): string {
  return `/places/${id}`;
}
