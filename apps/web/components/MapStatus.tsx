"use client";

import type { PlacesState } from "@/lib/use-places";

type MapStatusProps = {
  state: PlacesState;
  /** Categories or filters are narrowing the results. */
  filtering?: boolean;
  onRetry: () => void;
  className?: string;
};

/**
 * One small message over the map: loading, error (with retry), nothing in
 * view, or more places than were drawn. Announced politely to screen readers.
 */
export default function MapStatus({ state, filtering = false, onRetry, className = "" }: MapStatusProps) {
  let content: React.ReactNode = null;
  if (state.status === "loading") {
    content = (
      <>
        <span
          aria-hidden="true"
          className="size-3.5 animate-spin rounded-full border-2 border-zinc-300 dark:border-zinc-600 border-t-zinc-800 dark:border-t-zinc-200"
        />
        Loading places…
      </>
    );
  } else if (state.status === "error") {
    content = (
      <>
        <span>Couldn&apos;t load places. {state.message}</span>
        <button
          type="button"
          onClick={onRetry}
          className="rounded-full bg-zinc-900 dark:bg-zinc-100 px-3 py-1 text-xs font-medium text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-300 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900 focus-visible:outline-none"
        >
          Retry
        </button>
      </>
    );
  } else if (state.status === "success" && state.data.features.length === 0) {
    content = filtering
      ? "Nothing here matches your categories and filters. Try zooming out or loosening them."
      : "No places here. Try zooming out.";
  } else if (state.status === "success" && state.data.truncated) {
    content = `Showing the first ${state.data.features.length.toLocaleString()} places. Zoom in to see all.`;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none flex justify-center ${className}`}
    >
      {content && (
        <div className="pointer-events-auto flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full motion-safe:animate-rise-in bg-white dark:bg-zinc-900 px-4 py-2 text-sm text-zinc-700 dark:text-zinc-300 shadow-float ring-1 ring-black/5 dark:ring-white/10">
          {content}
        </div>
      )}
    </div>
  );
}
