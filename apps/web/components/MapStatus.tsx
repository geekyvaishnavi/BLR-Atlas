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
          className="size-3.5 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-800"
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
          className="rounded-full bg-zinc-900 px-3 py-1 text-xs font-medium text-white hover:bg-zinc-700 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 focus-visible:outline-none"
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
        <div className="pointer-events-auto flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-sm text-zinc-800 shadow-md ring-1 ring-zinc-200">
          {content}
        </div>
      )}
    </div>
  );
}
