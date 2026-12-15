import type { CategoryId } from "@/lib/categories";
import { buildHref } from "@/lib/url-state";
import type {
  AvailableFilters,
  LocalityDetail,
  LocalitySummary,
  PlaceDetail,
  PlaceFeatureCollection,
  SearchResults,
  SourceInfo,
  TreeFeatureCollection,
} from "./types";

/** Base URL of the read API. Set NEXT_PUBLIC_API_URL in apps/web/.env.local to override. */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(
  /\/$/,
  "",
);

/** [west, south, east, north] in degrees. */
export type BBox = [number, number, number, number];

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function getJson<T>(path: string, params: URLSearchParams, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(API_URL + buildHref(path, params), { signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("Can't reach the BLR Atlas API.");
  }
  if (!response.ok) {
    throw new ApiError(`The API answered ${response.status}.`, response.status);
  }
  return (await response.json()) as T;
}

/** Enough for every place in Bengaluru at once (the API allows up to 25,000). */
export const PLACES_LIMIT = 25000;

export type PlacesQuery = {
  bbox: BBox;
  categories: readonly CategoryId[];
  amenities?: readonly string[];
  cuisines?: readonly string[];
  locality?: string | null;
  /** Only places within `radiusM` metres of `near` ([longitude, latitude]). */
  near?: [number, number] | null;
  radiusM?: number | null;
  /** Only places open now (by opening hours, Bengaluru time). */
  openNow?: boolean;
};

export function fetchPlaces(query: PlacesQuery, signal?: AbortSignal): Promise<PlaceFeatureCollection> {
  const params = new URLSearchParams({
    bbox: query.bbox.map((n) => n.toFixed(5)).join(","),
    limit: String(PLACES_LIMIT),
  });
  if (query.categories.length > 0) params.set("categories", query.categories.join(","));
  if (query.amenities?.length) params.set("amenities", query.amenities.join(","));
  if (query.cuisines?.length) params.set("cuisine", query.cuisines.join(","));
  if (query.locality) params.set("locality", query.locality);
  if (query.openNow) params.set("open_now", "true");
  if (query.near && query.radiusM) {
    params.set("near", query.near.map((n) => n.toFixed(5)).join(","));
    params.set("radius", String(Math.round(query.radiusM)));
  }
  return getJson<PlaceFeatureCollection>("/places", params, signal);
}

/** Trees mapped in OSM within `bbox`, for the 3D map. */
export function fetchTrees(bbox: BBox, signal?: AbortSignal): Promise<TreeFeatureCollection> {
  const params = new URLSearchParams({ bbox: bbox.map((n) => n.toFixed(5)).join(","), limit: "20000" });
  return getJson<TreeFeatureCollection>("/trees", params, signal);
}

export function fetchPlace(id: number, signal?: AbortSignal): Promise<PlaceDetail> {
  return getJson<PlaceDetail>(`/places/${id}`, new URLSearchParams(), signal);
}

export function fetchSearch(q: string, signal?: AbortSignal): Promise<SearchResults> {
  return getJson<SearchResults>("/search", new URLSearchParams({ q }), signal);
}

export function fetchLocality(slug: string, signal?: AbortSignal): Promise<LocalityDetail> {
  return getJson<LocalityDetail>(`/localities/${encodeURIComponent(slug)}`, new URLSearchParams(), signal);
}

export function fetchAvailableFilters(
  categories: readonly CategoryId[],
  signal?: AbortSignal,
): Promise<AvailableFilters> {
  const params = new URLSearchParams();
  if (categories.length > 0) params.set("categories", categories.join(","));
  return getJson<AvailableFilters>("/meta/filters", params, signal);
}

export function fetchLocalities(signal?: AbortSignal): Promise<LocalitySummary[]> {
  return getJson<LocalitySummary[]>("/localities", new URLSearchParams(), signal);
}

export function fetchSources(signal?: AbortSignal): Promise<SourceInfo[]> {
  return getJson<SourceInfo[]>("/meta/sources", new URLSearchParams(), signal);
}
