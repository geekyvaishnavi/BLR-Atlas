"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";

type ShareButtonProps = {
  /** What is being shared, e.g. the place's name. */
  title: string;
  className?: string;
};

type Status = "idle" | "copied" | "failed";

/**
 * Shares the page as it is now: the URL already holds the open place and the
 * map view. Uses the device's share sheet where there is one (phones), else
 * copies the link.
 */
export default function ShareButton({ title, className = "" }: ShareButtonProps) {
  const [status, setStatus] = useState<Status>("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const show = (next: Status) => {
    setStatus(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("idle"), 2000);
  };

  const share = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: `${title} · BLR Atlas`, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return; // closed the sheet
        // Otherwise (not allowed here, say), fall back to copying.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      show("copied");
    } catch {
      show("failed");
    }
  };

  const label = status === "copied" ? "Link copied" : status === "failed" ? "Couldn't copy the link" : `Share ${title}`;
  return (
    <button
      type="button"
      onClick={share}
      aria-label={label}
      title={status === "idle" ? "Share" : label}
      className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-zinc-900 px-3 text-sm font-medium text-zinc-800 dark:text-zinc-200 ring-1 ring-zinc-200 dark:ring-zinc-800 transition active:scale-[0.97] hover:bg-zinc-50 dark:hover:bg-zinc-800/60 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900 focus-visible:outline-none ${className}`}
    >
      <Icon
        key={status}
        name={status === "copied" ? "check" : "share"}
        className={`size-4 ${status === "copied" ? "motion-safe:animate-pop" : ""}`}
      />
      {status === "copied" && <span className="motion-safe:animate-fade-up">Copied</span>}
      {/* Announce the outcome; the label change alone isn't read out. */}
      <span role="status" className="sr-only">
        {status === "copied" ? "Link copied" : status === "failed" ? "Couldn't copy the link" : ""}
      </span>
    </button>
  );
}
