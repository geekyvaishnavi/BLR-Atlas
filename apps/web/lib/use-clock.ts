"use client";

import { useSyncExternalStore } from "react";

/*
 * The current time in whole minutes, shared by every caller and updated
 * every 30 seconds. null while hydrating (the server's time would differ
 * from the browser's, so nothing time-based is rendered on the server).
 */
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= setInterval(() => listeners.forEach((l) => l()), 30_000);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

const minuteNow = () => Math.floor(Date.now() / 60_000);

/** Minutes since the Unix epoch, or null during server render and hydration. */
export function useClockMinutes(): number | null {
  return useSyncExternalStore(subscribe, minuteNow, () => null);
}
