"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { BBox } from "@/lib/api/client";
import type { MapFocus } from "@/lib/map-focus";
import type { SelectedPoint } from "@/lib/map-layers";
import { MAP_PARAM, formatMapView, parseMapView, type MapViewState } from "@/lib/map-view";
import { replaceSearchParams } from "@/lib/url-state";
import { useAvailableFilters } from "@/lib/use-available-filters";
import { effectiveFilters, useFilters } from "@/lib/use-filters";
import { usePlaceDetail } from "@/lib/use-place-detail";
import { usePlaces } from "@/lib/use-places";
import { useSelectedCategories } from "@/lib/use-selected-categories";
import { useSelectedPlace } from "@/lib/use-selected-place";
import BottomSheet from "./BottomSheet";
import DetailPanel from "./DetailPanel";
import MapStatus from "./MapStatus";
import type { MapViewChange } from "./MapView";
import MapViewLoader from "./MapViewLoader";
import PlaceDetail from "./PlaceDetail";

/**
 * The map with live places, plus details for the selected one. Categories,
 * filters, the selected place and the map position all live in the URL, so
 * a refresh or a shared link shows the same thing. Must sit inside <Suspense>.
 */
export default function PlacesMap({ focus = null }: { focus?: MapFocus | null }) {
  const searchParams = useSearchParams();
  // Read once: afterwards the map owns its position and writes it back.
  const [initialView] = useState(() => parseMapView(searchParams.get(MAP_PARAM)));
  const [view, setView] = useState<{ bbox: BBox; centre: MapViewState } | null>(null);

  const { selected: categories } = useSelectedCategories();
  const { filters } = useFilters();
  const { available, localities } = useAvailableFilters(categories);
  const applied = useMemo(
    () => effectiveFilters(filters, available, localities),
    [filters, available, localities],
  );
  const { selectedId, select, clear } = useSelectedPlace();

  const radiusM = applied.withinKm ? applied.withinKm * 1000 : null;
  const places = usePlaces(view?.bbox ?? null, {
    categories,
    amenities: applied.amenities,
    cuisines: applied.cuisines,
    locality: applied.locality,
    near: radiusM && view ? [view.centre.longitude, view.centre.latitude] : null,
    radiusM,
  });
  const detail = usePlaceDetail(selectedId);

  const onViewChange = useCallback(({ bbox, view: centre }: MapViewChange) => {
    setView({ bbox, centre });
    replaceSearchParams((params) => params.set(MAP_PARAM, formatMapView(centre)));
  }, []);

  // Drop filters from the URL that no longer apply, so links stay honest.
  useEffect(() => {
    if (!available || !localities) return;
    replaceSearchParams((params) => {
      const set = (key: string, values: string[]) =>
        values.length ? params.set(key, values.join(",")) : params.delete(key);
      set("amenities", applied.amenities);
      set("cuisine", applied.cuisines);
      if (!applied.locality) params.delete("locality");
    });
  }, [available, localities, applied]);

  // Show the name straight away from the map point; details fill in after.
  const loadedFeature = places.data?.features.find((f) => f.id === selectedId);
  const detailPlace = detail.state.status === "success" ? detail.state.place : null;
  const title = detailPlace?.name ?? loadedFeature?.properties.name ?? "Place details";

  // Where to draw the selected pin: from its details (always available), or
  // from the loaded points while details are still on the way.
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
  const filtering =
    categories.length > 0 ||
    applied.amenities.length > 0 ||
    applied.cuisines.length > 0 ||
    applied.locality !== null ||
    applied.withinKm !== null;

  return (
    <>
      <main className="relative min-w-0 flex-1">
        <MapViewLoader
          className="absolute inset-0"
          initialView={initialView}
          radiusM={radiusM}
          places={places.data}
          selectedPlace={selectedPoint}
          focus={focus}
          onViewChange={onViewChange}
          onSelectPlace={select}
        />
        <MapStatus
          state={places}
          filtering={filtering}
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
