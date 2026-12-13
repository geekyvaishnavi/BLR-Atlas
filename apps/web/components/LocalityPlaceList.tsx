import Link from "next/link";
import type { LocalityDetail, PlaceFeatureCollection } from "@/lib/api/types";
import { CATEGORIES } from "@/lib/categories";
import { placeOnMapHref } from "@/lib/locality-links";

const COLORS = new Map<string, string>(CATEGORIES.map((c) => [c.id, c.color]));

/**
 * Every place in the locality, grouped by category (largest group first, as in
 * the bars). Groups start closed so long lists don't bury the page.
 */
export default function LocalityPlaceList({
  counts,
  places,
}: {
  counts: LocalityDetail["category_counts"];
  places: PlaceFeatureCollection;
}) {
  const byCategory = new Map<string, PlaceFeatureCollection["features"]>();
  for (const feature of places.features) {
    const list = byCategory.get(feature.properties.category) ?? [];
    list.push(feature);
    byCategory.set(feature.properties.category, list);
  }

  return (
    <div className="divide-y divide-zinc-100 rounded-xl ring-1 ring-zinc-200">
      {counts.map((c) => {
        const features = (byCategory.get(c.category) ?? []).toSorted((a, b) =>
          a.properties.name.localeCompare(b.properties.name),
        );
        return (
          <details key={c.category} className="group">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none focus-visible:ring-inset">
              <span
                aria-hidden="true"
                className="size-2.5 rounded-full"
                style={{ backgroundColor: COLORS.get(c.category) }}
              />
              <span className="flex-1">{c.label}</span>
              <span className="tabular-nums text-zinc-500">{c.count}</span>
              <span aria-hidden="true" className="text-zinc-400 transition-transform group-open:rotate-90">
                ›
              </span>
            </summary>
            <ul className="columns-1 gap-6 px-4 pb-3 text-sm sm:columns-2">
              {features.map((f) => (
                <li key={f.id} className="break-inside-avoid py-0.5">
                  <Link
                    href={placeOnMapHref(f.id, ...f.geometry.coordinates)}
                    className="text-zinc-700 underline decoration-zinc-300 underline-offset-2 hover:text-zinc-900 hover:decoration-zinc-900"
                  >
                    {f.properties.name}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
    </div>
  );
}
