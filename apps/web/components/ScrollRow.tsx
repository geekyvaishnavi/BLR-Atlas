"use client";

import { useCallback, useEffect, useRef, useState, type ComponentProps } from "react";
import Icon from "./Icon";

const FADE = "2.5rem";

/**
 * A single horizontally scrolling row. Edges fade out where there is more to
 * see, and on desktop arrow buttons scroll it (touch and keyboard users scroll
 * or tab through it directly, so the arrows are mouse-only).
 */
export default function ScrollRow({ children, className = "", ...rest }: ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const start = el.scrollLeft > 1;
    const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    update();
    const resizes = new ResizeObserver(update);
    const watch = () => {
      resizes.disconnect();
      resizes.observe(el);
      for (const child of el.children) resizes.observe(child);
    };
    watch();
    // Items can appear or go (e.g. the "Clear" chip): watch the new set.
    const mutations = new MutationObserver(() => {
      watch();
      update();
    });
    mutations.observe(el, { childList: true });
    return () => {
      resizes.disconnect();
      mutations.disconnect();
    };
  }, [update]);

  const scrollBy = (direction: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.7, behavior: reduceMotion ? "auto" : "smooth" });
  };

  const mask = `linear-gradient(to right, ${edges.start ? `transparent, #000 ${FADE}` : "#000"}, ${
    edges.end ? `#000 calc(100% - ${FADE}), transparent` : "#000"
  })`;

  return (
    // `className` may position the row (e.g. absolute), so the arrows get their own relative box.
    <div className={className}>
      <div className="relative">
        <div
          ref={ref}
          onScroll={update}
          {...rest}
          // Vertical padding keeps the chips' shadows from being clipped.
          className="-my-3 flex gap-2 overflow-x-auto py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ maskImage: mask, WebkitMaskImage: mask }}
        >
          {children}
        </div>
        {edges.start && <ArrowButton direction={-1} onClick={() => scrollBy(-1)} />}
        {edges.end && <ArrowButton direction={1} onClick={() => scrollBy(1)} />}
      </div>
    </div>
  );
}

function ArrowButton({ direction, onClick }: { direction: 1 | -1; onClick: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      onClick={onClick}
      className={`absolute top-1/2 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 shadow-float hover:bg-zinc-50 hover:text-zinc-900 dark:ring-1 dark:ring-white/10 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 md:flex ${
        direction === 1 ? "right-0" : "left-0"
      }`}
    >
      <Icon name={direction === 1 ? "chevronRight" : "chevronLeft"} className="size-4" />
    </button>
  );
}
