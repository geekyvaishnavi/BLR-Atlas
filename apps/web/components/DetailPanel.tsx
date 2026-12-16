"use client";

import type { ReactNode } from "react";
import Icon from "./Icon";

type DetailPanelProps = {
  open: boolean;
  /** Accessible name; the content draws its own visible heading. */
  title: string;
  onClose: () => void;
  children?: ReactNode;
};

/**
 * Place details in a card floating over the map's right edge (desktop),
 * below the category chips. As tall as its content, up to the bottom of the
 * map. Renders nothing while closed. On mobile the same content goes in
 * <BottomSheet> instead.
 */
export default function DetailPanel({ open, title, onClose, children }: DetailPanelProps) {
  if (!open) return null;
  return (
    <aside
      aria-label={title}
      className="absolute top-[3.75rem] right-3 z-20 hidden max-h-[calc(100%-4.5rem)] w-96 flex-col overflow-hidden rounded-2xl bg-white dark:bg-zinc-900 shadow-float ring-1 ring-black/5 dark:ring-white/10 motion-safe:animate-panel-in md:flex"
    >
      <CloseButton onClick={onClose} label="Close details" />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
    </aside>
  );
}

/** Round close button floating in the card's top-right corner, over any header colour. */
export function CloseButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="absolute top-3 right-3 z-10 flex size-8 items-center justify-center rounded-full bg-white/80 dark:bg-zinc-900/80 text-zinc-600 dark:text-zinc-400 shadow-sm ring-1 ring-black/5 dark:ring-white/10 backdrop-blur hover:bg-white dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-50 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none"
    >
      <Icon name="close" className="size-4" />
    </button>
  );
}
