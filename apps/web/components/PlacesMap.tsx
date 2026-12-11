"use client";

import { useState } from "react";
import type { BBox } from "@/lib/api/client";
import { useSelectedCategories } from "@/lib/use-selected-categories";
import { usePlaces } from "@/lib/use-places";
import { useSelectedPlace } from "@/lib/use-selected-place";
import DetailPanel from "./DetailPanel";
import MapStatus from "./MapStatus";
import MapViewLoader from "./MapViewLoader";

/**
 * The map with live places, plus the detail panel for the selected one.
 * Reads categories and the selected place from the URL, so it must sit
 * inside a <Suspense> boundary.
 */
export default function PlacesMap() {
  const [bbox, setBbox] = useState<BBox | null>(null);
  const { selected: categories } = useSelectedCategories();
  const { selectedId, select, clear } = useSelectedPlace();
  const places = usePlaces(bbox, categories);

  // The name is known when the place is among the loaded points; Phase 6
  // fetches full details.
  const selectedName =
    places.data?.features.find((f) => f.id === selectedId)?.properties.name ?? "Place details";

  return (
    <>
      <main className="relative min-w-0 flex-1">
        <MapViewLoader
          className="absolute inset-0"
          places={places.data}
          selectedPlaceId={selectedId}
          onBoundsChange={setBbox}
          onSelectPlace={select}
        />
        <MapStatus
          state={places}
          onRetry={places.retry}
          className="absolute inset-x-0 bottom-10 z-10 px-4"
        />
      </main>

      <DetailPanel open={selectedId !== null} title={selectedName} onClose={clear} />
    </>
  );
}
