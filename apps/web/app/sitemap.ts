import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { fetchLocalities, fetchPlaces } from "@/lib/api/client";
import { BENGALURU_BBOX } from "@/lib/map-config";
import { placeHref } from "@/lib/place-meta";
import { siteUrl } from "@/lib/site-url";

/** Every place and neighbourhood page, so search engines can find them. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("hours");
  const base = siteUrl();
  const url = (path: string) => new URL(path, base).toString();
  const pages: MetadataRoute.Sitemap = [
    { url: url("/"), changeFrequency: "weekly", priority: 1 },
    { url: url("/localities"), changeFrequency: "weekly", priority: 0.8 },
    { url: url("/about"), changeFrequency: "monthly", priority: 0.3 },
  ];
  try {
    const [localities, places] = await Promise.all([
      fetchLocalities(),
      fetchPlaces({ bbox: BENGALURU_BBOX, categories: [] }),
    ]);
    for (const locality of localities) {
      pages.push({ url: url(`/localities/${locality.slug}`), changeFrequency: "weekly", priority: 0.7 });
    }
    for (const place of places.features) {
      pages.push({ url: url(placeHref(place.id)), changeFrequency: "monthly", priority: 0.5 });
    }
  } catch {
    // API unreachable: list the fixed pages only, rather than failing.
  }
  return pages;
}
