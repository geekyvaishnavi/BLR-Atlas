"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { PlaceFeature } from "@/lib/api/types";
import { placeOnMapHref } from "@/lib/locality-links";

/**
 * One category's places, collapsed by default. The list is only rendered once
 * opened: a busy locality has hundreds of places, and keeping them all in the
 * DOM made the page slow to become interactive.
 */
export default function LocalityPlaceGroup({ summary, places }: { summary: ReactNode; places: PlaceFeature[] }) {
  const [opened, setOpened] = useState(false);
  return (
    <details className="group" onToggle={(e) => e.currentTarget.open && setOpened(true)}>
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium transition-colors hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none focus-visible:ring-inset">
        {summary}
        <span aria-hidden="true" className="text-zinc-500 transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      {opened && (
        <ul className="columns-1 gap-6 px-4 pb-3 text-sm sm:columns-2">
          {places.map((f) => (
            <li key={f.id} className="break-inside-avoid py-0.5">
              <Link
                href={placeOnMapHref(f.id, ...f.geometry.coordinates)}
                className="rounded-sm text-zinc-700 underline decoration-zinc-300 underline-offset-2 hover:text-zinc-900 hover:decoration-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
              >
                {f.properties.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
