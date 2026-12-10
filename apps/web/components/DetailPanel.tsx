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
 * Right-hand panel for place details (desktop). Renders nothing while closed.
 * On mobile the same content goes in <BottomSheet> instead (Phase 6).
 */
export default function DetailPanel({ open, title, onClose, children }: DetailPanelProps) {
  if (!open) return null;
  return (
    <aside
      aria-label={title}
      className="hidden w-96 shrink-0 flex-col border-l border-zinc-200 bg-white md:flex"
    >
      <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-4 py-3">
        <h2 className="truncate text-base font-semibold text-zinc-900">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
        >
          <Icon name="close" className="size-5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
    </aside>
  );
}
