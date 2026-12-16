"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { CATEGORIES } from "@/lib/categories";
import { humanize } from "@/lib/place-format";
import { countActiveFilters } from "@/lib/use-active-filter-count";
import { useAvailableFilters } from "@/lib/use-available-filters";
import { DISTANCE_STEPS_KM, effectiveFilters, useFilters } from "@/lib/use-filters";
import { useSelectedCategories } from "@/lib/use-selected-categories";
import { useSelectedPlace } from "@/lib/use-selected-place";
import {
  currentPosition,
  isInBengaluru,
  locateUser,
  useUserLocation,
  type UserLocationState,
} from "@/lib/use-user-location";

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
  const {
    filters,
    setLocality,
    setWithinKm,
    setDistanceFrom,
    toggleAmenity,
    toggleCuisine,
    setOpenNow,
    clear,
  } = useFilters();
  const location = useUserLocation();
  const { selectedId } = useSelectedPlace();
  const { available, localities } = useAvailableFilters(categories);
  const applied = effectiveFilters(filters, available, localities);
  const [showAllCuisines, setShowAllCuisines] = useState(false);

  const activeCount = countActiveFilters(applied);
  const stepIndex = applied.withinKm ? DISTANCE_STEPS_KM.indexOf(applied.withinKm as never) + 1 : 0;
  const fromMe = applied.distanceFrom === "me";
  // An open place takes the map centre's role (PlacesMap measures from it).
  const fromPlace = !fromMe && selectedId !== null;
  const fromLabel = fromMe ? "your location" : fromPlace ? "the selected place" : "the map centre";

  const cuisines = available?.cuisines ?? [];
  // Keep chosen cuisines visible even if they're outside the top list.
  const visibleCuisines = showAllCuisines
    ? cuisines
    : cuisines.filter((c, i) => i < CUISINES_SHOWN || applied.cuisines.includes(c.value));

  return (
    <div className="space-y-6 text-sm text-zinc-800 dark:text-zinc-200">
      {activeCount > 0 && (
        <div className="flex items-center justify-between">
          <span className="text-zinc-500 dark:text-zinc-400">
            {activeCount} filter{activeCount === 1 ? "" : "s"} on
          </span>
          <button
            type="button"
            onClick={clear}
            className="rounded-md px-2 py-1 font-medium text-zinc-900 dark:text-zinc-50 underline decoration-zinc-300 dark:decoration-zinc-600 underline-offset-2 hover:decoration-zinc-900 dark:hover:decoration-zinc-100 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none"
          >
            Clear all
          </button>
        </div>
      )}

      {localities && localities.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor={`${id}-locality`} className={headingClass}>
              Locality
            </label>
            <Link
              href="/localities"
              className="rounded text-sm text-zinc-600 dark:text-zinc-400 underline decoration-zinc-300 dark:decoration-zinc-600 underline-offset-2 hover:text-zinc-900 dark:hover:text-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none"
            >
              Explore neighbourhoods
            </Link>
          </div>
          <select
            id={`${id}-locality`}
            value={applied.locality ?? ""}
            onChange={(e) => setLocality(e.target.value || null)}
            className="h-10 w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 focus:border-zinc-400 dark:focus:border-zinc-500 focus:ring-2 focus:ring-zinc-900/10 dark:focus:ring-white/10 focus:outline-none"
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
          <span className="text-zinc-600 dark:text-zinc-400" aria-hidden="true">
            {applied.withinKm ? `Within ${applied.withinKm} km` : "Any distance"}
          </span>
        </div>
        <div
          role="radiogroup"
          aria-label="Measure distance from"
          className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 p-1"
        >
          {(
            [
              ["centre", fromPlace ? "Selected place" : "Map centre"],
              ["me", "My location"],
            ] as const
          ).map(([value, label]) => {
            const on = applied.distanceFrom === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  setDistanceFrom(value);
                  // Ask straight from the click, so the browser prompt follows the tap.
                  if (value === "me" && !currentPosition(location)) locateUser();
                }}
                className={`flex h-8 items-center justify-center gap-1.5 rounded-md text-xs font-medium focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none ${
                  on ? "bg-white dark:bg-zinc-600 text-zinc-900 dark:text-zinc-50 shadow-sm" : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50"
                }`}
              >
                {value === "me" && <LocationIcon />}
                {label}
              </button>
            );
          })}
        </div>
        <input
          id={`${id}-distance`}
          type="range"
          min={0}
          max={DISTANCE_STEPS_KM.length}
          step={1}
          value={stepIndex}
          aria-valuetext={
            applied.withinKm ? `Within ${applied.withinKm} km of ${fromLabel}` : "Any distance"
          }
          onChange={(e) => {
            const i = Number(e.target.value);
            setWithinKm(i === 0 ? null : DISTANCE_STEPS_KM[i - 1]);
          }}
          className="w-full accent-zinc-900 dark:accent-zinc-100"
        />
        {fromMe ? (
          <LocationStatus state={location} />
        ) : (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {fromPlace
              ? "Measured from the selected place. Close it to measure from the map centre."
              : "Measured from the centre of the map."}
          </p>
        )}
      </section>

      <section className="space-y-1">
        <h3 className={headingClass}>Opening hours</h3>
        <label className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/60">
          <input
            type="checkbox"
            checked={applied.openNow}
            onChange={(e) => setOpenNow(e.target.checked)}
            className="mt-0.5 size-4 accent-zinc-900 dark:accent-zinc-100"
          />
          <span className="min-w-0 flex-1">
            <span className="block">Open now</span>
            <span className="block text-xs text-zinc-500 dark:text-zinc-400">
              Only places whose opening hours are in OpenStreetMap, about 1 in 9. Bengaluru time.
            </span>
          </span>
        </label>
      </section>

      {available === null ? (
        <p className="text-zinc-500 dark:text-zinc-400" aria-busy="true">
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
                    className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                  >
                    <input
                      type="checkbox"
                      checked={applied.amenities.includes(f.key)}
                      onChange={() => toggleAmenity(f.key)}
                      className="mt-0.5 size-4 accent-zinc-900 dark:accent-zinc-100"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block">{f.label}</span>
                      {scope && <span className="block text-xs text-zinc-500 dark:text-zinc-400">{scope}</span>}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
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
                      className={`rounded-full border px-2.5 py-1 text-xs focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-zinc-900 focus-visible:outline-none ${
                        on
                          ? "border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                          : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-600"
                      }`}
                    >
                      {humanize(c.value)}{" "}
                      <span className={on ? "text-zinc-300 dark:text-zinc-600" : "text-zinc-500 dark:text-zinc-400"}>{c.count}</span>
                    </button>
                  );
                })}
              </div>
              {cuisines.length > CUISINES_SHOWN && (
                <button
                  type="button"
                  onClick={() => setShowAllCuisines((v) => !v)}
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300 underline decoration-zinc-300 dark:decoration-zinc-600 underline-offset-2 hover:decoration-zinc-900 dark:hover:decoration-zinc-100"
                >
                  {showAllCuisines ? "Show fewer" : `Show all ${cuisines.length}`}
                </button>
              )}
            </section>
          )}

          {available.filters.length === 0 && cuisines.length === 0 && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              No amenity details are recorded for these categories yet.
            </p>
          )}
        </>
      )}

      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Amenities are as recorded on OpenStreetMap; places without a record aren&apos;t counted.{" "}
        <Link
          href="/about"
          className="rounded-sm underline decoration-zinc-300 dark:decoration-zinc-600 underline-offset-2 hover:text-zinc-900 dark:hover:text-zinc-50 hover:decoration-zinc-900 dark:hover:decoration-zinc-100 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none"
        >
          About the data
        </Link>
      </p>
    </div>
  );
}

const headingClass = "block text-xs font-semibold tracking-wide text-zinc-500 dark:text-zinc-400 uppercase";

/** What "My location" is doing, and what to do if it can't work. */
function LocationStatus({ state }: { state: UserLocationState }) {
  const position = currentPosition(state);
  let message: React.ReactNode;
  let canRetry = true;
  if (state.status === "idle" || (state.status === "locating" && !position)) {
    message = "Finding your location…";
    canRetry = false;
  } else if (position && !isInBengaluru(position)) {
    message = "You seem to be outside Bengaluru, so there are no places in range.";
  } else if (position) {
    message = `Measured from your location (accurate to about ${formatAccuracy(position.accuracyM)}).`;
  } else if (state.status === "denied") {
    message =
      "Location access is blocked. Allow it for this site in your browser settings, then try again. Until then, distance isn't applied.";
  } else if (state.status === "unavailable") {
    message = "Your location isn't available on this device or connection, so distance isn't applied.";
  } else {
    message = "Couldn't get your location in time, so distance isn't applied.";
  }

  return (
    <div className="flex items-start justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400" aria-live="polite">
      <p>{message}</p>
      {canRetry && (
        <button
          type="button"
          onClick={locateUser}
          disabled={state.status === "locating"}
          className="shrink-0 font-medium text-zinc-900 dark:text-zinc-50 underline decoration-zinc-300 dark:decoration-zinc-600 underline-offset-2 hover:decoration-zinc-900 dark:hover:decoration-zinc-100 disabled:text-zinc-400 dark:disabled:text-zinc-500 disabled:no-underline"
        >
          {state.status === "locating" ? "Updating…" : position ? "Update" : "Try again"}
        </button>
      )}
    </div>
  );
}

function formatAccuracy(metres: number): string {
  return metres >= 1000 ? `${(metres / 1000).toFixed(1)} km` : `${Math.max(5, Math.round(metres / 5) * 5)} m`;
}

function LocationIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5" fill="none" stroke="currentColor">
      <circle cx="8" cy="8" r="2.5" fill="currentColor" stroke="none" />
      <circle cx="8" cy="8" r="5.5" strokeWidth="1.5" />
      <path d="M8 0.5v2M8 13.5v2M0.5 8h2M13.5 8h2" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
