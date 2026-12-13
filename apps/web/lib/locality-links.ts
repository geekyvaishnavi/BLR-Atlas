import { formatMapView } from "./map-view";
import { PLACE_FOCUS_ZOOM } from "./map-focus";
import { buildHref } from "./url-state";

/** The main map, zoomed to a place with its details open. */
export function placeOnMapHref(id: number, longitude: number, latitude: number): string {
  const params = new URLSearchParams({
    place: String(id),
    map: formatMapView({ zoom: PLACE_FOCUS_ZOOM, latitude, longitude }),
  });
  return buildHref("/", params);
}

/** The main map, filtered to a locality and centred on it. */
export function localityOnMapHref(slug: string, [longitude, latitude]: [number, number]): string {
  const params = new URLSearchParams({
    locality: slug,
    map: formatMapView({ zoom: 14, latitude, longitude }),
  });
  return buildHref("/", params);
}

/** How the area was drawn, in words. Approximate areas must say so (README §11). */
export function describeArea(locality: {
  name: string;
  area_kind: "boundary" | "approximate";
  radius_m?: number | null;
  centre_label?: string | null;
}): string {
  if (locality.area_kind === "boundary") return "Area: the OpenStreetMap outline of " + locality.name + ".";
  const distance = locality.radius_m ? formatDistance(locality.radius_m) : null;
  const centre = locality.centre_label ?? `the OpenStreetMap point for ${locality.name}`;
  return distance
    ? `Approximate area: within ${distance} of ${centre}. OpenStreetMap has no outline for it.`
    : `Approximate area around ${centre}. OpenStreetMap has no outline for it.`;
}

function formatDistance(metres: number): string {
  return metres >= 1000 ? `${(metres / 1000).toLocaleString("en-IN")} km` : `${metres} m`;
}
