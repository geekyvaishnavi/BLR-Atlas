/**
 * Single source of truth for place categories (PRODUCT.md §5.2).
 *
 * `color` is used for chips now and for map points later, so every colour
 * keeps at least 4.5:1 contrast against white text.
 */
export const CATEGORIES = [
  { id: "cafe", label: "Cafes", icon: "cafe", color: "#92400e" },
  { id: "restaurant", label: "Restaurants", icon: "restaurant", color: "#c2410c" },
  { id: "park", label: "Parks", icon: "park", color: "#15803d" },
  { id: "bookstore", label: "Bookstores", icon: "bookstore", color: "#6d28d9" },
  { id: "library", label: "Libraries", icon: "library", color: "#1d4ed8" },
  { id: "attraction", label: "Tourist attractions", icon: "attraction", color: "#be185d" },
  { id: "shopping", label: "Shopping", icon: "shopping", color: "#a21caf" },
  { id: "museum", label: "Museums", icon: "museum", color: "#0e7490" },
  { id: "entertainment", label: "Entertainment", icon: "entertainment", color: "#b91c1c" },
  { id: "sports", label: "Sports and activities", icon: "sports", color: "#4d7c0f" },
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
