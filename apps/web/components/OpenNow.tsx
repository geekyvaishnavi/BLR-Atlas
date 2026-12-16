"use client";

import type { HoursInterval } from "@/lib/api/types";
import { describeStatus, openStatus } from "@/lib/opening-status";
import { useClockMinutes } from "@/lib/use-clock";

/**
 * "Open now · until 11 pm" from the place's parsed hours, in Bengaluru time.
 * Renders nothing until the browser knows the time (not on the server), and
 * nothing when the hours couldn't be read.
 */
export default function OpenNow({ hours }: { hours: HoursInterval[] | null }) {
  const minutes = useClockMinutes();
  if (!hours || minutes === null) return null;
  const status = openStatus(hours, minutes);
  return (
    <span className={`block font-medium ${status.open ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
      {describeStatus(status, minutes)}
    </span>
  );
}
