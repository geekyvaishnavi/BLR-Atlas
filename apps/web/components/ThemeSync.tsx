"use client";

import { useEffect } from "react";
import { applyTheme, isNightNow } from "@/lib/theme";

const TICK_MS = 60_000;

/**
 * Keeps the interface's light or dark theme in step with Bengaluru's sky
 * (and the visitor's night-button choice) on every page. Renders nothing.
 */
export default function ThemeSync() {
  useEffect(() => {
    const sync = () => applyTheme(isNightNow());
    sync();
    const timer = setInterval(sync, TICK_MS);
    // Another tab pressed the night button.
    window.addEventListener("storage", sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return null;
}
