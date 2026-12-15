import { cacheLife } from "next/cache";
import { ApiError, fetchLocality, fetchPlace } from "./api/client";

/*
 * Server-side reads for pages, metadata and link-preview images. Cached for
 * an hour: the data only changes when it is re-imported. A missing place or
 * locality is null; other API errors are thrown.
 */

export async function getPlace(id: number) {
  "use cache";
  cacheLife("hours");
  try {
    return await fetchPlace(id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function getLocality(slug: string) {
  "use cache";
  cacheLife("hours");
  try {
    return await fetchLocality(slug);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** A place id from the URL, or null if it isn't one. */
export function parsePlaceId(raw: string | null | undefined): number | null {
  const id = Number(raw);
  return raw && Number.isSafeInteger(id) && id > 0 ? id : null;
}
