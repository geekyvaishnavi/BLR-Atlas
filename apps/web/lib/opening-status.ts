import type { HoursInterval } from "./api/types";

/*
 * Whether a place is open, from the weekly schedule the API parsed out of its
 * OSM opening_hours. Always in Bengaluru time (UTC+5:30, no daylight saving),
 * wherever the viewer is.
 */

const IST_OFFSET_MIN = 330;
const DAY = 24 * 60;
const WEEK = 7 * DAY;
const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export type OpenStatus =
  | { open: true; always: true }
  | { open: true; always: false; closesAt: number }
  | { open: false; opensAt: number | null };

/** Minutes since Monday 00:00 in Bengaluru, for a time in epoch minutes. */
function weekMinute(epochMinutes: number): number {
  const local = epochMinutes + IST_OFFSET_MIN;
  // 1 Jan 1970 was a Thursday: day 3 when Monday is 0.
  const day = (Math.floor(local / DAY) + 3) % 7;
  return day * DAY + (((local % DAY) + DAY) % DAY);
}

/**
 * Open or closed at `epochMinutes`, with when that changes (as minutes since
 * Monday 00:00, wrapping). Back-to-back intervals, like an evening that runs
 * into the next morning, count as one stretch.
 */
export function openStatus(hours: HoursInterval[], epochMinutes: number): OpenStatus {
  const now = weekMinute(epochMinutes);
  // The week's intervals on a line, repeated a week either side for wrap-around.
  const spans = [-WEEK, 0, WEEK]
    .flatMap((shift) => hours.map((h) => [h.day * DAY + h.opens + shift, h.day * DAY + h.closes + shift]))
    .sort((a, b) => a[0] - b[0]);
  const merged: number[][] = [];
  for (const [start, end] of spans) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  const current = merged.find(([start, end]) => start <= now && now < end);
  if (current) {
    return current[1] - current[0] >= 2 * WEEK ? { open: true, always: true } : { open: true, always: false, closesAt: current[1] };
  }
  const next = merged.find(([start]) => start > now);
  return { open: false, opensAt: next ? next[0] : null };
}

/** "Open now · until 11 pm", "Closed now · opens Tue 9 am", "Open 24 hours". */
export function describeStatus(status: OpenStatus, epochMinutes: number): string {
  if (status.open && status.always) return "Open 24 hours";
  const today = Math.floor(weekMinute(epochMinutes) / DAY);
  if (status.open) return `Open now · until ${clock(status.closesAt, today)}`;
  return status.opensAt === null ? "Closed now" : `Closed now · opens ${clock(status.opensAt, today)}`;
}

/** A week minute as "11 pm", with the day if it isn't today, e.g. "Tue 9:30 am". */
function clock(weekMin: number, today: number): string {
  const wrapped = ((weekMin % WEEK) + WEEK) % WEEK;
  const day = Math.floor(wrapped / DAY);
  const minute = wrapped % DAY;
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  const time = `${h % 12 === 0 ? 12 : h % 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
  if (day === today) return time;
  if (day === (today + 1) % 7) return minute === 0 ? `midnight` : `tomorrow ${time}`;
  return `${DAY_NAMES[day]} ${time}`;
}
