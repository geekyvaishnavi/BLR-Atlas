import type { LocalityDetail, PlaceFeatureCollection } from "@/lib/api/types";
import { CATEGORIES } from "@/lib/categories";
import LocalityPlaceGroup from "./LocalityPlaceGroup";

const COLORS = new Map<string, string>(CATEGORIES.map((c) => [c.id, c.color]));

/** Every place in the locality, grouped by category, largest group first (as in the bars). */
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
    <div className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-xl ring-1 ring-zinc-200 dark:ring-zinc-800">
      {counts.map((c) => (
        <LocalityPlaceGroup
          key={c.category}
          places={(byCategory.get(c.category) ?? []).toSorted((a, b) =>
            a.properties.name.localeCompare(b.properties.name),
          )}
          summary={
            <>
              <span
                aria-hidden="true"
                className="size-2.5 rounded-full"
                style={{ backgroundColor: COLORS.get(c.category) }}
              />
              <span className="flex-1">{c.label}</span>
              <span className="tabular-nums text-zinc-500 dark:text-zinc-400">{c.count}</span>
            </>
          }
        />
      ))}
    </div>
  );
}
