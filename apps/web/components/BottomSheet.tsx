"use client";

import { useEffect, useId, type ReactNode } from "react";
import { CloseButton } from "./DetailPanel";
import Icon from "./Icon";

type BottomSheetProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children?: ReactNode;
  className?: string;
  /**
   * The content draws its own heading (place details): no title row, and the
   * close button floats in the corner. `title` still names the dialog.
   */
  bare?: boolean;
};

/**
 * Mobile bottom sheet: slides up over the map, closes on backdrop tap, the
 * close button or Escape. Hidden from assistive tech while closed (`inert`).
 */
export default function BottomSheet({
  open,
  title,
  onClose,
  children,
  className = "",
  bare = false,
}: BottomSheetProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <div className={`fixed inset-0 z-30 ${open ? "" : "pointer-events-none"} ${className}`} inert={!open}>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`absolute inset-0 bg-zinc-900/20 dark:bg-black/50 transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0"}`}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={bare ? undefined : titleId}
        aria-label={bare ? title : undefined}
        className={`absolute inset-x-0 bottom-0 flex max-h-[70dvh] flex-col overflow-hidden rounded-t-2xl bg-white dark:bg-zinc-900 shadow-2xl transition-transform duration-200 ease-out ${
          open ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div
          aria-hidden="true"
          className={`mx-auto mt-2 h-1 w-10 rounded-full bg-zinc-300 dark:bg-zinc-600 ${bare ? "absolute inset-x-0 top-0 z-10" : ""}`}
        />
        {bare ? (
          <CloseButton onClick={onClose} label={`Close ${title}`} />
        ) : (
          <div className="flex items-center justify-between px-4 pt-2 pb-3">
            <h2 id={titleId} className="text-lg leading-snug font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title.toLowerCase()}`}
              className="rounded-md p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none"
            >
              <Icon name="close" className="size-5" />
            </button>
          </div>
        )}
        <div
          className={`min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))] ${bare ? "" : "px-4"}`}
        >
          {children}
        </div>
      </section>
    </div>
  );
}
