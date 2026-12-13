/**
 * Single source of truth for place categories (PRODUCT.md §5.2).
 *
 * `color` fills the chips and the map markers, both with white text or icons
 * on top, so every colour keeps at least 4.5:1 contrast against white. Hues
 * are spread around the wheel so neighbouring categories stay distinct; the
 * marker icon tells apart the few that sit close.
 */
export const CATEGORIES = [
  { id: "cafe", label: "Cafes", icon: "cafe", color: "#8B5A3C" },
  { id: "restaurant", label: "Restaurants", icon: "restaurant", color: "#C8470B" },
  { id: "park", label: "Parks", icon: "park", color: "#2B7F3C" },
  { id: "bookstore", label: "Bookstores", icon: "bookstore", color: "#6741D9" },
  { id: "library", label: "Libraries", icon: "library", color: "#1971C2" },
  { id: "attraction", label: "Tourist attractions", icon: "attraction", color: "#E03131" },
  { id: "shopping", label: "Shopping", icon: "shopping", color: "#C2255C" },
  { id: "museum", label: "Museums", icon: "museum", color: "#3B5BDB" },
  { id: "entertainment", label: "Entertainment", icon: "entertainment", color: "#AE3EC9" },
  { id: "sports", label: "Sports and activities", icon: "sports", color: "#5C7F0B" },
  { id: "coworking", label: "Coworking spaces", icon: "coworking", color: "#495057" },
  { id: "bakery", label: "Bakeries and desserts", icon: "bakery", color: "#A66300" },
  { id: "bar", label: "Bars and pubs", icon: "bar", color: "#8E1B5F" },
  { id: "hotel", label: "Hotels and stays", icon: "hotel", color: "#087F5B" },
  { id: "lake", label: "Lakes", icon: "lake", color: "#0B7285" },
] as const;

export type Category = (typeof CATEGORIES)[number];
export type CategoryId = Category["id"];
export type CategoryIconName = Category["icon"];

const CATEGORY_IDS = new Set<string>(CATEGORIES.map((c) => c.id));

export function isCategoryId(value: string): value is CategoryId {
  return CATEGORY_IDS.has(value);
}

/** Parse a comma-separated URL param, dropping unknown ids, in config order. */
export function parseCategoryIds(param: string | null): CategoryId[] {
  if (!param) return [];
  const requested = new Set(param.split(",").map((s) => s.trim()));
  return CATEGORIES.filter((c) => requested.has(c.id)).map((c) => c.id);
}
