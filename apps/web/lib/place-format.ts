/**
 * Turning stored values into display text. Every function returns only what
 * the data says; unknown values are shown as recorded, never reinterpreted.
 */
import type { Amenity } from "./api/types";

/** "south_indian" → "South indian" (first letter only, so names stay as written). */
export function humanize(value: string): string {
  const text = value.replaceAll("_", " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Subcategories that repeat the category add nothing, so they're hidden. */
const REDUNDANT_SUBCATEGORIES = new Set([
  "cafe",
  "restaurant",
  "park",
  "books",
  "library",
  "museum",
  "attraction",
  "coworking_space",
  "coworking",
  "hotel",
  "lake",
]);
const SUBCATEGORY_LABELS: Record<string, string> = {
  gallery: "Art gallery",
  marketplace: "Market",
  pitch: "Sports ground",
  arts_centre: "Arts centre",
  coffee: "Coffee shop",
  tea: "Tea shop",
};

export function subcategoryLabel(subcategory: string | null): string | null {
  if (!subcategory || REDUNDANT_SUBCATEGORIES.has(subcategory)) return null;
  return SUBCATEGORY_LABELS[subcategory] ?? humanize(subcategory);
}

/** Labels for OSM amenity values (ingestion/README.md §5). */
const AMENITY_TEXT: Record<string, Record<string, string>> = {
  outdoor_seating: { yes: "Outdoor seating", no: "No outdoor seating" },
  takeaway: { yes: "Takeaway", only: "Takeaway only", no: "No takeaway" },
  internet_access: {
    wlan: "Wi-Fi",
    yes: "Internet access",
    terminal: "Internet terminal",
    wired: "Wired internet",
    no: "No internet access",
  },
  wheelchair: {
    yes: "Wheelchair accessible",
    limited: "Partly wheelchair accessible",
    no: "Not wheelchair accessible",
  },
  diet_vegetarian: {
    yes: "Vegetarian options",
    only: "Vegetarian only",
    limited: "Few vegetarian options",
    no: "No vegetarian options",
  },
  diet_vegan: {
    yes: "Vegan options",
    only: "Vegan only",
    limited: "Few vegan options",
    no: "No vegan options",
  },
};
const AMENITY_NAMES: Record<string, string> = {
  outdoor_seating: "Outdoor seating",
  takeaway: "Takeaway",
  internet_access: "Internet",
  wheelchair: "Wheelchair",
  diet_vegetarian: "Vegetarian",
  diet_vegan: "Vegan",
};

/**
 * How an amenity value reads: the place has it, has it in part, doesn't have
 * it, or a value we have no wording for (shown as recorded).
 */
export type AmenityTone = "yes" | "partly" | "no" | "other";

export type AmenityFeature = { label: string; tone: AmenityTone };

function toneOf(value: string, known: boolean): AmenityTone {
  if (!known) return "other";
  if (value === "no") return "no";
  if (value === "limited") return "partly";
  return "yes";
}

/** One entry per amenity, plus the cuisines as their own list. */
export function describeAmenities(amenities: Amenity[]): {
  features: AmenityFeature[];
  cuisines: string[];
} {
  const features: AmenityFeature[] = [];
  const cuisines: string[] = [];
  for (const a of amenities) {
    if (a.amenity === "cuisine") {
      cuisines.push(humanize(a.value));
      continue;
    }
    const known = AMENITY_TEXT[a.amenity]?.[a.value];
    features.push({
      label: known ?? `${AMENITY_NAMES[a.amenity] ?? humanize(a.amenity)}: ${a.value}`,
      tone: toneOf(a.value, known !== undefined),
    });
  }
  // Has it first, then partly, then doesn't: what a place offers reads first.
  const order: Record<AmenityTone, number> = { yes: 0, partly: 1, other: 2, no: 3 };
  features.sort((x, y) => order[x.tone] - order[y.tone]);
  return { features, cuisines };
}

/** OSM allows several values separated by ";". */
export function splitValues(value: string): string[] {
  return value
    .split(";")
    .map((v) => v.trim())
    .filter(Boolean);
}

/**
 * A safe link for a website as recorded in OSM. Adds https:// when the scheme
 * is missing ("www.example.in"); anything that isn't http(s) gets no link.
 */
export function websiteHref(website: string): string | null {
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(website) ? website : `https://${website}`;
  try {
    const url = new URL(candidate);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/** Website text without the scheme and trailing slash, for display. */
export function websiteLabel(website: string): string {
  return website.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

export function phoneHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export function directionsHref(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
}

export function formatCoordinates(latitude: number, longitude: number): string {
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" });
export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

/** Human names and licence links for the sources we import. */
const SOURCES: Record<string, { name: string; licenceUrl?: string; copyrightUrl?: string }> = {
  osm: {
    name: "OpenStreetMap",
    licenceUrl: "https://opendatacommons.org/licenses/odbl/",
    copyrightUrl: "https://www.openstreetmap.org/copyright",
  },
};

export function sourceInfo(source: string) {
  return SOURCES[source] ?? { name: source };
}
