"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { BBox } from "@/lib/api/client";
import type { MapFocus } from "@/lib/map-focus";
import type { SelectedPoint } from "@/lib/map-layers";
import { BENGALURU_BBOX } from "@/lib/map-config";
import { MAP_PARAM, formatMapView, parseMapView, type MapViewState } from "@/lib/map-view";
import { replaceSearchParams } from "@/lib/url-state";
import { useAvailableFilters } from "@/lib/use-available-filters";
import { effectiveFilters, useFilters } from "@/lib/use-filters";
import { usePlaceDetail } from "@/lib/use-place-detail";
import { usePlaces } from "@/lib/use-places";
import { useSelectedCategories } from "@/lib/use-selected-categories";
import { useSelectedPlace } from "@/lib/use-selected-place";
import {
  currentPosition,
  isInBengaluru,
  locateUser,
  locateUserOnce,
  useUserLocation,
} from "@/lib/use-user-location";
import BottomSheet from "./BottomSheet";
import DetailPanel from "./DetailPanel";
import { useClockMinutes } from "@/lib/use-clock";
import { useTrees } from "@/lib/use-trees";
import MapStatus from "./MapStatus";
import type { MapViewChange } from "./MapView";
import MapViewLoader from "./MapViewLoader";
import PlaceDetail from "./PlaceDetail";

/**
 * The map with live places, plus details for the selected one. Categories,
 * filters, the selected place and the map position all live in the URL, so
 * a refresh or a shared link shows the same thing. Must sit inside <Suspense>.
 */
type PlacesMapProps = {
  focus?: MapFocus | null;
  /** Ask the map to move (e.g. to your location). */
  onFocusMap?: (focus: MapFocus) => void;
};

const LOCATE_ZOOM = 15;

export default function PlacesMap({ focus = null, onFocusMap }: PlacesMapProps) {
  const searchParams = useSearchParams();
  // Read once: afterwards the map owns its position and writes it back.
  const [initialView] = useState(() => parseMapView(searchParams.get(MAP_PARAM)));
  // A link to a view or a place opens right there; only a bare visit may fly in.
  const [intro] = useState(() => !searchParams.has(MAP_PARAM) && !searchParams.has("place"));
  const [view, setView] = useState<{ bbox: BBox; centre: MapViewState } | null>(null);

  const { selected: categories } = useSelectedCategories();
  const { filters } = useFilters();
  const { available, localities } = useAvailableFilters(categories);
  const applied = useMemo(
    () => effectiveFilters(filters, available, localities),
    [filters, available, localities],
  );
  const { selectedId, select, clear } = useSelectedPlace();

  // "My location": ask the browser once (also when opening a ?from=me link).
  const fromMe = applied.distanceFrom === "me";
  useEffect(() => {
    if (fromMe) locateUserOnce();
  }, [fromMe]);
  // The same object until a new fix arrives, so the map doesn't refit for nothing.
  const location = useUserLocation();
  const position = currentPosition(location);

  // "Show my location" button: fly there once a position is known.
  const locatePendingRef = useRef(false);
  const [notice, setNotice] = useState<string | null>(null);
  const onLocate = useCallback(() => {
    setNotice(null);
    locatePendingRef.current = true;
    locateUser();
  }, []);
  useEffect(() => {
    if (!locatePendingRef.current) return;
    let message: string | null = null;
    if (position) {
      if (isInBengaluru(position)) {
        onFocusMap?.({
          kind: "point",
          longitude: position.longitude,
          latitude: position.latitude,
          zoom: LOCATE_ZOOM,
        });
      } else {
        message = "You seem to be outside Bengaluru, so there's nothing to show around you.";
      }
    } else if (location.status === "denied") {
      message = "Location access is blocked. Allow it for this site in your browser settings.";
    } else if (location.status === "unavailable" || location.status === "error") {
      message = "Couldn't find your location. Try again in a moment.";
    } else {
      return; // still looking
    }
    locatePendingRef.current = false;
    // A one-off message about the browser's answer, not state derived from props.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (message) setNotice(message);
  }, [position, location.status, onFocusMap]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  const detail = usePlaceDetail(selectedId);
  const detailPlace = detail.state.status === "success" ? detail.state.place : null;

  // A fixed centre for the distance circle: your location if you chose it,
  // else the open place (so you see what's near it). Coordinates come from
  // the place's details, which load straight after it's selected.
  const selectedLng = selectedId !== null ? detailPlace?.longitude : undefined;
  const selectedLat = selectedId !== null ? detailPlace?.latitude : undefined;
  const radiusCentre = useMemo<[number, number] | null>(() => {
    if (fromMe) return position ? [position.longitude, position.latitude] : null;
    return selectedLng !== undefined && selectedLat !== undefined
      ? [selectedLng, selectedLat]
      : null;
  }, [fromMe, position, selectedLng, selectedLat]);

  // Until your location is known, the distance can't be measured from it, so
  // it isn't applied (the filter panel says so) rather than guessed.
  const near: [number, number] | null = radiusCentre
    ? radiusCentre
    : !fromMe && view
      ? [view.centre.longitude, view.centre.latitude]
      : null;
  const radiusM = applied.withinKm && near ? applied.withinKm * 1000 : null;
  // "Open now" changes with the clock: refetch every 5 minutes while it's on.
  const minutes = useClockMinutes();
  const openNowRefresh = applied.openNow && minutes !== null ? Math.floor(minutes / 5) : null;
  const trees = useTrees(view?.bbox ?? null, view?.centre.zoom ?? null);
  // The whole city at once (about 11k points, ~270 KB gzipped), not just the
  // view: panning and zooming then need no request, only changing filters does.
  const places = usePlaces(BENGALURU_BBOX, {
    categories,
    amenities: applied.amenities,
    cuisines: applied.cuisines,
    locality: applied.locality,
    near: radiusM ? near : null,
    radiusM,
    openNow: applied.openNow,
  }, openNowRefresh);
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
  const titleCategory = detailPlace?.category ?? loadedFeature?.properties.category ?? null;
  const content = (
    <PlaceDetail
      state={detail.state}
      onRetry={detail.retry}
      title={title}
      category={titleCategory}
    />
  );
  const filtering =
    categories.length > 0 ||
    applied.amenities.length > 0 ||
    applied.cuisines.length > 0 ||
    applied.locality !== null ||
    radiusM !== null;

  return (
    <>
      {/* data-detail-open moves the map controls clear of the details card (globals.css). */}
      <main className="absolute inset-0" data-detail-open={selectedId !== null}>
        <MapViewLoader
          className="absolute inset-0"
          initialView={initialView}
          intro={intro}
          radiusM={radiusM}
          radiusCentre={radiusCentre}
          userLocation={position}
          places={places.data}
          trees={trees}
          selectedPlace={selectedPoint}
          focus={focus}
          onViewChange={onViewChange}
          onSelectPlace={select}
          onLocate={onLocate}
          locating={location.status === "locating"}
        />
        <MapStatus
          state={places}
          filtering={filtering}
          onRetry={places.retry}
          className="absolute inset-x-0 bottom-12 z-10 px-4"
        />
        {notice && (
          <div role="alert" className="absolute inset-x-0 bottom-24 z-10 flex justify-center px-4">
            <p className="max-w-[calc(100vw-2rem)] rounded-2xl motion-safe:animate-rise-in bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-sm text-white dark:text-zinc-900 shadow-float">
              {notice}
            </p>
          </div>
        )}
      </main>

      {/* Desktop: right panel. Mobile: bottom sheet. Each hides itself at the other size. */}
      <DetailPanel open={selectedId !== null} title={title} onClose={clear}>
        {content}
      </DetailPanel>
      <BottomSheet open={selectedId !== null} title={title} onClose={clear} className="md:hidden" bare>
        {content}
      </BottomSheet>
    </>
  );
}
