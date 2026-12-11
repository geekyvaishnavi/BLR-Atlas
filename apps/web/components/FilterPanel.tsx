"use client";

import { useId, useState } from "react";
import { CATEGORIES } from "@/lib/categories";
import { humanize } from "@/lib/place-format";
import { useAvailableFilters } from "@/lib/use-available-filters";
import { DISTANCE_STEPS_KM, effectiveFilters, useFilters } from "@/lib/use-filters";
import { useSelectedCategories } from "@/lib/use-selected-categories";

const CUISINES_SHOWN = 12;

/**
 * Filter controls, shared by the desktop sidebar and the mobile bottom sheet.
 * PRODUCT.md §5.4: only filters the data supports are shown (from
 * /meta/filters, each with how many places match). State lives in the URL.
 * Must sit inside a <Suspense> boundary.
 */
export default function FilterPanel() {
  const id = useId();
  const { selected: categories } = useSelectedCategories();
  const { filters, setLocality, setWithinKm, toggleAmenity, toggleCuisine, clear } = useFilters();
  const { available, localities } = useAvailableFilters(categories);
  const applied = effectiveFilters(filters, available, localities);
  const [showAllCuisines, setShowAllCuisines] = useState(false);

  const activeCount =
    (applied.locality ? 1 : 0) +
    (applied.withinKm ? 1 : 0) +
    applied.amenities.length +
    applied.cuisines.length;
  const stepIndex = applied.withinKm ? DISTANCE_STEPS_KM.indexOf(applied.withinKm as never) + 1 : 0;

  const cuisines = available?.cuisines ?? [];
  // Keep chosen cuisines visible even if they're outside the top list.
  const visibleCuisines = showAllCuisines
    ? cuisines
    : cuisines.filter((c, i) => i < CUISINES_SHOWN || applied.cuisines.includes(c.value));

  return (
    <div className="space-y-6 text-sm text-zinc-800">
      {activeCount > 0 && (
        <div className="flex items-center justify-between">
          <span className="text-zinc-500">
            {activeCount} filter{activeCount === 1 ? "" : "s"} on
          </span>
          <button
            type="button"
            onClick={clear}
            className="rounded-md px-2 py-1 font-medium text-zinc-900 underline decoration-zinc-300 underline-offset-2 hover:decoration-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
          >
            Clear all
          </button>
        </div>
      )}

      {localities && localities.length > 0 && (
        <section className="space-y-2">
          <label htmlFor={`${id}-locality`} className={headingClass}>
            Locality
          </label>
          <select
            id={`${id}-locality`}
            value={applied.locality ?? ""}
            onChange={(e) => setLocality(e.target.value || null)}
            className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 focus:border-zinc-400 focus:ring-2 focus:ring-zinc-900/10 focus:outline-none"
          >
            <option value="">All of Bengaluru</option>
            {localities.map((l) => (
              <option key={l.slug} value={l.slug}>
                {l.name}
              </option>
            ))}
          </select>
        </section>
      )}

      <section className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor={`${id}-distance`} className={headingClass}>
            Distance
          </label>
          <span className="text-zinc-600" aria-hidden="true">
            {applied.withinKm ? `Within ${applied.withinKm} km` : "Any distance"}
          </span>
        </div>
        <input
          id={`${id}-distance`}
          type="range"
          min={0}
          max={DISTANCE_STEPS_KM.length}
          step={1}
          value={stepIndex}
          aria-valuetext={
            applied.withinKm ? `Within ${applied.withinKm} km of the map centre` : "Any distance"
          }
          onChange={(e) => {
            const i = Number(e.target.value);
            setWithinKm(i === 0 ? null : DISTANCE_STEPS_KM[i - 1]);
          }}
          className="w-full accent-zinc-900"
        />
        <p className="text-xs text-zinc-500">Measured from the centre of the map.</p>
      </section>

      {available === null ? (
        <p className="text-zinc-500" aria-busy="true">
          Loading filters…
        </p>
      ) : (
        <>
          {available.filters.length > 0 && (
            <fieldset className="space-y-1">
              <legend className={`${headingClass} mb-1`}>Amenities</legend>
              {available.filters.map((f) => {
                const appliesToAll =
                  categories.length > 0 && categories.every((c) => f.categories.includes(c));
                const scope = appliesToAll
                  ? null
                  : f.categories
                      .map((c) => CATEGORIES.find((cat) => cat.id === c)?.label ?? c)
                      .join(", ");
                return (
                  <label
                    key={f.key}
                    className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-zinc-50"
                  >
                    <input
                      type="checkbox"
                      checked={applied.amenities.includes(f.key)}
                      onChange={() => toggleAmenity(f.key)}
                      className="mt-0.5 size-4 accent-zinc-900"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block">{f.label}</span>
                      {scope && <span className="block text-xs text-zinc-500">{scope}</span>}
                    </span>
                    <span className="text-xs text-zinc-500 tabular-nums">
                      {f.count.toLocaleString()}
                    </span>
                  </label>
                );
              })}
            </fieldset>
          )}

          {cuisines.length > 0 && (
            <section className="space-y-2">
              <h3 id={`${id}-cuisine`} className={headingClass}>
                Cuisine
              </h3>
              <div role="group" aria-labelledby={`${id}-cuisine`} className="flex flex-wrap gap-1.5">
                {visibleCuisines.map((c) => {
                  const on = applied.cuisines.includes(c.value);
                  return (
                    <button
                      key={c.value}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleCuisine(c.value)}
                      className={`rounded-full border px-2.5 py-1 text-xs focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-1 focus-visible:outline-none ${
                        on
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300"
                      }`}
                    >
                      {humanize(c.value)}{" "}
                      <span className={on ? "text-zinc-300" : "text-zinc-400"}>{c.count}</span>
                    </button>
                  );
                })}
              </div>
              {cuisines.length > CUISINES_SHOWN && (
                <button
                  type="button"
                  onClick={() => setShowAllCuisines((v) => !v)}
                  className="text-xs font-medium text-zinc-700 underline decoration-zinc-300 underline-offset-2 hover:decoration-zinc-900"
                >
                  {showAllCuisines ? "Show fewer" : `Show all ${cuisines.length}`}
                </button>
              )}
            </section>
          )}

          {available.filters.length === 0 && cuisines.length === 0 && (
            <p className="text-xs text-zinc-500">
              No amenity details are recorded for these categories yet.
            </p>
          )}
        </>
      )}

      <p className="text-xs text-zinc-500">
        Amenities are as recorded on OpenStreetMap; places without a record aren&apos;t counted.
      </p>
    </div>
  );
}

const headingClass = "block text-xs font-semibold tracking-wide text-zinc-500 uppercase";
