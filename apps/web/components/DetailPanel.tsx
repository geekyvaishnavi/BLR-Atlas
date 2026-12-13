"use client";

import type { ReactNode } from "react";
import Icon from "./Icon";

type DetailPanelProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children?: ReactNode;
};

/**
 * Place details in a card floating over the map's right edge (desktop),
 * below the category chips. Renders nothing while closed. On mobile the same
 * content goes in <BottomSheet> instead.
 */
export default function DetailPanel({ open, title, onClose, children }: DetailPanelProps) {
  if (!open) return null;
  return (
    <aside
      aria-label={title}
      className="absolute top-[3.75rem] right-3 bottom-3 z-20 hidden w-96 flex-col overflow-hidden rounded-2xl bg-white shadow-float ring-1 ring-black/5 motion-safe:animate-panel-in md:flex"
    >
      <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
        <h2 className="line-clamp-2 text-xl leading-snug font-semibold tracking-tight text-zinc-900">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="-mt-1 -mr-1.5 shrink-0 rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
        >
          <Icon name="close" className="size-5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
    </aside>
  );
}
