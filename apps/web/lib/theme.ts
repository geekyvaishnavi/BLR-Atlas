import { phaseAt, type Phase } from "./map-daylight";

/*
 * The interface follows the map: dark after dusk in Bengaluru, light from
 * dawn, unless the visitor pressed the map's night button, which holds until
 * the next sunrise or sunset. The map (lib/map-night.ts) and every page read
 * the same answer from here, so they never disagree.
 *
 * The theme is set as `data-theme` on <html>; Tailwind's `dark:` variant
 * keys off it (app/globals.css).
 */

const CHOICE_KEY = "blr-atlas:night-choice";
/** The last theme shown, read by THEME_SCRIPT so the first paint is already right. */
const THEME_KEY = "blr-atlas:theme";

type Choice = { night: boolean; phase: Phase };

/** The visitor's own choice, if made during the current day or night. */
function storedChoice(phase: Phase): boolean | null {
  try {
    const choice = JSON.parse(localStorage.getItem(CHOICE_KEY) ?? "null") as Choice | null;
    return choice && choice.phase === phase && typeof choice.night === "boolean" ? choice.night : null;
  } catch {
    return null;
  }
}

/** Night now: the visitor's choice for this day or night, else the real sky. */
export function isNightNow(): boolean {
  const phase = phaseAt(new Date());
  return storedChoice(phase) ?? phase === "night";
}

/**
 * Remember the visitor's choice until the sky next changes. Choosing what the
 * sky shows anyway just goes back to following it.
 */
export function chooseNight(night: boolean): void {
  const phase = phaseAt(new Date());
  try {
    if (night === (phase === "night")) localStorage.removeItem(CHOICE_KEY);
    else localStorage.setItem(CHOICE_KEY, JSON.stringify({ night, phase } satisfies Choice));
  } catch {
    // Storage blocked: the choice still applies, it just isn't remembered.
  }
}

/** How long the day-to-night cross-fade runs (app/globals.css, .theme-switching). */
const SWITCH_MS = 500;
let switchTimer: ReturnType<typeof setTimeout> | undefined;

/** Show the interface dark or light. A change while the page is open cross-fades. */
export function applyTheme(night: boolean): void {
  const root = document.documentElement;
  const theme = night ? "dark" : "light";
  if (root.dataset.theme === theme) return;
  // Only fade a real change, not the first theme a page is given.
  if (root.dataset.theme) {
    root.classList.add("theme-switching");
    clearTimeout(switchTimer);
    switchTimer = setTimeout(() => root.classList.remove("theme-switching"), SWITCH_MS);
  }
  root.dataset.theme = theme;
  // Native controls (scrollbars, selects, checkboxes) follow too.
  root.style.colorScheme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Not remembered; ThemeSync still sets it once the page runs.
  }
}

/**
 * Inline in <head>, before anything paints: show the last theme straight
 * away, so a night visit doesn't flash white. ThemeSync then checks it
 * against the sky.
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t==="dark"||t==="light"){document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t}}catch(e){}`;
