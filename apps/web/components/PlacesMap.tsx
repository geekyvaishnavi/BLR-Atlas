"use client";

import { useMemo, useState } from "react";
import type { BBox } from "@/lib/api/client";
import type { MapFocus } from "@/lib/map-focus";
import type { SelectedPoint } from "@/lib/map-layers";
import { useSelectedCategories } from "@/lib/use-selected-categories";
import { usePlaceDetail } from "@/lib/use-place-detail";
import { usePlaces } from "@/lib/use-places";
import { useSelectedPlace } from "@/lib/use-selected-place";
import BottomSheet from "./BottomSheet";
import DetailPanel from "./DetailPanel";
import MapStatus from "./MapStatus";
import MapViewLoader from "./MapViewLoader";
import PlaceDetail from "./PlaceDetail";

/**
 * The map with live places, plus details for the selected one.
 * Reads categories and the selected place from the URL, so it must sit
 * inside a <Suspense> boundary.
 */
export default function PlacesMap({ focus = null }: { focus?: MapFocus | null }) {
  const [bbox, setBbox] = useState<BBox | null>(null);
  const { selected: categories } = useSelectedCategories();
  const { selectedId, select, clear } = useSelectedPlace();
  const places = usePlaces(bbox, categories);
  const detail = usePlaceDetail(selectedId);

  // Show the name straight away from the map point; details fill in after.
  const title =
    (detail.state.status === "success" ? detail.state.place.name : undefined) ??
    places.data?.features.find((f) => f.id === selectedId)?.properties.name ??
    "Place details";
  // Where to draw the selected pin: from its details (always available), or
  // from the loaded points while details are still on the way.
  const loadedFeature = places.data?.features.find((f) => f.id === selectedId);
  const detailPlace = detail.state.status === "success" ? detail.state.place : null;
  const pinLongitude = detailPlace?.longitude ?? loadedFeature?.geometry.coordinates[0];
  const pinLatitude = detailPlace?.latitude ?? loadedFeature?.geometry.coordinates[1];
  const pinCategory = detailPlace?.category ?? loadedFeature?.properties.category;
  const selectedPoint = useMemo<SelectedPoint | null>(
    () =>
      selectedId !== null &&
      pinLongitude !== undefined &&
      pinLatitude !== undefined &&
      pinCategory !== undefined
        ? { id: selectedId, longitude: pinLongitude, latitude: pinLatitude, category: pinCategory }
        : null,
    [selectedId, pinLongitude, pinLatitude, pinCategory],
  );
  const content = <PlaceDetail state={detail.state} onRetry={detail.retry} />;

  return (
    <>
      <main className="relative min-w-0 flex-1">
        <MapViewLoader
          className="absolute inset-0"
          places={places.data}
          selectedPlace={selectedPoint}
          focus={focus}
          onBoundsChange={setBbox}
          onSelectPlace={select}
        />
        <MapStatus
          state={places}
          onRetry={places.retry}
          className="absolute inset-x-0 bottom-10 z-10 px-4"
        />
      </main>

      {/* Desktop: right panel. Mobile: bottom sheet. Each hides itself at the other size. */}
      <DetailPanel open={selectedId !== null} title={title} onClose={clear}>
        {content}
      </DetailPanel>
      <BottomSheet open={selectedId !== null} title={title} onClose={clear} className="md:hidden">
        {content}
      </BottomSheet>
    </>
  );
}
