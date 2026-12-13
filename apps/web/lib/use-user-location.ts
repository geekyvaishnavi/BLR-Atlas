"use client";

import { useSyncExternalStore } from "react";
import { BENGALURU_CENTER } from "./map-config";

export type UserPosition = { longitude: number; latitude: number; accuracyM: number };

export type UserLocationState =
  | { status: "idle" }
  | { status: "locating"; position: UserPosition | null }
  | { status: "ready"; position: UserPosition }
  | { status: "denied" }
  | { status: "unavailable" }
  | { status: "error" };

/** Further than this from central Bengaluru, there is no data around you. */
const AREA_RADIUS_KM = 50;

/**
 * The browser's location, shared by every component that asks for it (the
 * filter panel is mounted twice, once for desktop and once for mobile).
 * Kept in memory only: it never goes into the URL, so links never reveal
 * where someone is.
 */
let state: UserLocationState = { status: "idle" };
const listeners = new Set<() => void>();

function setState(next: UserLocationState) {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const SERVER_STATE: UserLocationState = { status: "idle" };

export function useUserLocation(): UserLocationState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER_STATE,
  );
}

/** Ask the browser for the current position. Ignored while a request is running. */
export function locateUser(): void {
  if (state.status === "locating") return;
  if (typeof navigator === "undefined" || !("geolocation" in navigator) || !window.isSecureContext) {
    setState({ status: "unavailable" });
    return;
  }
  const previous = state.status === "ready" ? state.position : null;
  setState({ status: "locating", position: previous });
  navigator.geolocation.getCurrentPosition(
    ({ coords }) =>
      setState({
        status: "ready",
        position: {
          longitude: coords.longitude,
          latitude: coords.latitude,
          accuracyM: coords.accuracy,
        },
      }),
    (error) =>
      setState(
        error.code === error.PERMISSION_DENIED
          ? { status: "denied" }
          : error.code === error.POSITION_UNAVAILABLE
            ? { status: "unavailable" }
            : { status: "error" },
      ),
    { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
  );
}

/** Ask for the position only if nobody has yet (e.g. on load with ?from=me). */
export function locateUserOnce(): void {
  if (state.status === "idle") locateUser();
}

/** The position to measure from, if one is known (kept while re-locating). */
export function currentPosition(s: UserLocationState): UserPosition | null {
  return s.status === "ready" || s.status === "locating" ? s.position : null;
}

export function isInBengaluru({ longitude, latitude }: UserPosition): boolean {
  const [lng, lat] = BENGALURU_CENTER as [number, number];
  const rad = Math.PI / 180;
  const dLat = (latitude - lat) * rad;
  const dLng = (longitude - lng) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat * rad) * Math.cos(latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a)) <= AREA_RADIUS_KM;
}
