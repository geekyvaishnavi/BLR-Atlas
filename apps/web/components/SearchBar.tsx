"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { fetchLocality } from "@/lib/api/client";
import type {
  CategorySuggestion,
  LocalitySuggestion,
  PlaceSuggestion,
  SearchResults,
} from "@/lib/api/types";
import { CATEGORIES, isCategoryId } from "@/lib/categories";
import { PLACE_FOCUS_ZOOM, type MapFocus } from "@/lib/map-focus";
import { MIN_QUERY_LENGTH, useSearch } from "@/lib/use-search";
import { useSelectedCategories } from "@/lib/use-selected-categories";
import { useSelectedPlace } from "@/lib/use-selected-place";
import Icon from "./Icon";

type Option =
  | { kind: "category"; item: CategorySuggestion }
  | { kind: "locality"; item: LocalitySuggestion }
  | { kind: "place"; item: PlaceSuggestion };

const GROUPS = [
  { kind: "category", label: "Categories" },
  { kind: "locality", label: "Localities" },
  { kind: "place", label: "Places" },
] as const;

function toOptions(results: SearchResults | null): Option[] {
  if (!results) return [];
  return [
    ...results.categories.map((item) => ({ kind: "category", item }) as const),
    ...results.localities.map((item) => ({ kind: "locality", item }) as const),
    ...results.places.map((item) => ({ kind: "place", item }) as const),
  ];
}

type SearchBarProps = {
  className?: string;
  /** Called when a result should move the map. */
  onFocusMap?: (focus: MapFocus) => void;
};

/**
 * Search with grouped suggestions (WAI-ARIA combobox with a listbox popup).
 * ↑/↓ move through suggestions, Enter chooses, Escape closes (or clears).
 * Reads the URL, so it must sit inside a <Suspense> boundary.
 */
export default function SearchBar({ className = "", onFocusMap }: SearchBarProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const baseId = useId();
  const listboxId = `${baseId}-listbox`;
  const optionId = (i: number) => `${baseId}-option-${i}`;

  const search = useSearch(query);
  const { select } = useSelectedPlace();
  const { selected: selectedCategories, toggle: toggleCategory } = useSelectedCategories();

  const results =
    search.status === "success"
      ? search.results
      : search.status === "loading"
        ? search.previous
        : null;
  const options = useMemo(() => toOptions(results), [results]);
  const showPopup = open && query.trim().length >= MIN_QUERY_LENGTH;
  const active = activeIndex >= 0 && activeIndex < options.length ? activeIndex : -1;

  useEffect(() => {
    if (active >= 0) document.getElementById(optionId(active))?.scrollIntoView({ block: "nearest" });
    // optionId only depends on baseId, which never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // "/" anywhere (outside a text field) jumps to search, as on many sites.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName ?? "")) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const close = () => {
    setOpen(false);
    setActiveIndex(-1);
  };

  const choose = (option: Option) => {
    close();
    inputRef.current?.blur(); // dismisses the on-screen keyboard on mobile
    if (option.kind === "place") {
      const { id, name, longitude, latitude } = option.item;
      setQuery(name);
      select(id);
      onFocusMap?.({ kind: "point", longitude, latitude, zoom: PLACE_FOCUS_ZOOM, withDetails: true });
    } else if (option.kind === "category") {
      setQuery("");
      if (isCategoryId(option.item.id)) toggleCategory(option.item.id);
    } else {
      setQuery(option.item.name);
      fetchLocality(option.item.slug)
        .then((locality) => {
          if (locality.bbox) onFocusMap?.({ kind: "bounds", bbox: locality.bbox });
        })
        .catch(() => {
          // No boundary to fit to; the search text still shows the choice.
        });
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const n = options.length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      if (n === 0) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActiveIndex(active < 0 ? (step === 1 ? 0 : n - 1) : (active + step + n) % n);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (showPopup && n > 0) choose(options[active >= 0 ? active : 0]);
    } else if (e.key === "Escape") {
      // First Escape closes the list and keeps the text (browsers clear
      // type="search" on Escape by default); a second one clears it.
      if (showPopup) {
        e.preventDefault();
        close();
      } else {
        setQuery("");
      }
    }
  };

  let message: string | null = null;
  if (showPopup) {
    if (search.status === "error") message = "Search isn't available right now.";
    else if (search.status === "loading" && options.length === 0) message = "Searching…";
    else if (search.status === "success" && options.length === 0)
      message = `No matches for “${search.query}”.`;
  }
  const announcement =
    search.status === "success" && showPopup
      ? `${options.length} suggestion${options.length === 1 ? "" : "s"}`
      : "";

  return (
    <form role="search" onSubmit={(e) => e.preventDefault()} className={`relative ${className}`}>
      <label htmlFor={`${baseId}-input`} className="sr-only">
        Search places, localities and categories
      </label>
      <Icon
        name="search"
        className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
      />
      <input
        ref={inputRef}
        id={`${baseId}-input`}
        type="search"
        role="combobox"
        aria-expanded={showPopup && options.length > 0}
        aria-controls={listboxId}
        aria-autocomplete="list"
        aria-activedescendant={showPopup && active >= 0 ? optionId(active) : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder="Search Bengaluru"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={close}
        onKeyDown={onKeyDown}
        className="h-11 w-full rounded-full border border-transparent bg-white dark:bg-zinc-900 pr-4 pl-10 text-[15px] text-zinc-900 dark:text-zinc-50 shadow-float placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-300 dark:focus:border-zinc-600 focus:ring-4 focus:ring-zinc-900/5 dark:focus:ring-white/10 focus:outline-none md:h-10 md:rounded-xl md:bg-zinc-100 dark:md:bg-zinc-800 md:pr-10 md:hover:bg-zinc-200/70 dark:md:hover:bg-zinc-700/70 md:shadow-none md:focus:bg-white dark:md:focus:bg-zinc-900"
      />
      {!query && !open && <SlashHint />}

      <div
        className={`absolute inset-x-0 top-full z-40 mt-2 max-h-[60dvh] origin-top overflow-y-auto rounded-2xl motion-safe:animate-popover-in bg-white dark:bg-zinc-900 py-1 shadow-float ring-1 ring-black/5 dark:ring-white/10 ${
          showPopup && (options.length > 0 || message) ? "" : "hidden"
        }`}
        // Keep focus in the input when clicking a suggestion.
        onMouseDown={(e) => e.preventDefault()}
      >
        {message && <p className="px-4 py-3 text-sm text-zinc-500 dark:text-zinc-400">{message}</p>}
        <ul id={listboxId} role="listbox" aria-label="Search suggestions">
          {GROUPS.map((group) => {
            const groupOptions = options.filter((o) => o.kind === group.kind);
            if (groupOptions.length === 0) return null;
            const headingId = `${baseId}-${group.kind}`;
            return (
              <li key={group.kind} role="presentation">
                <div
                  id={headingId}
                  className="px-4 pt-2 pb-1 text-xs font-semibold tracking-wide text-zinc-500 dark:text-zinc-400 uppercase"
                >
                  {group.label}
                </div>
                <ul role="group" aria-labelledby={headingId}>
                  {groupOptions.map((option) => {
                    // Position in the flat list, which ↑/↓ and aria-activedescendant use.
                    const i = options.indexOf(option);
                    return (
                      <li
                        key={`${option.kind}-${"id" in option.item ? option.item.id : option.item.slug}`}
                        id={optionId(i)}
                        role="option"
                        aria-selected={i === active}
                        onClick={() => choose(option)}
                        onMouseMove={() => i !== active && setActiveIndex(i)}
                        className={`flex cursor-pointer items-center gap-3 px-4 py-2 ${
                          i === active ? "bg-zinc-100 dark:bg-zinc-800" : ""
                        }`}
                      >
                        <OptionContent option={option} selectedCategories={selectedCategories} />
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </form>
  );
}

function OptionContent({
  option,
  selectedCategories,
}: {
  option: Option;
  selectedCategories: readonly string[];
}) {
  if (option.kind === "category") {
    const category = CATEGORIES.find((c) => c.id === option.item.id);
    const isOn = selectedCategories.includes(option.item.id);
    return (
      <>
        <span className="category-ink" style={{ "--cat": category?.color } as CSSProperties}>
          {category && <Icon name={category.icon} className="size-5" />}
        </span>
        <span className="min-w-0 flex-1 text-sm text-zinc-900 dark:text-zinc-50">{option.item.label}</span>
        <span className="text-xs text-zinc-500 dark:text-zinc-400">{isOn ? "Hide from map" : "Show on map"}</span>
      </>
    );
  }
  if (option.kind === "locality") {
    return (
      <>
        <Icon name="pin" className="size-5 text-zinc-400 dark:text-zinc-500" />
        <span className="text-sm text-zinc-900 dark:text-zinc-50">{option.item.name}</span>
      </>
    );
  }
  const place = option.item;
  const category = CATEGORIES.find((c) => c.id === place.category);
  return (
    <>
      <span
        aria-hidden="true"
        className="size-2.5 shrink-0 rounded-full"
        style={{ backgroundColor: category?.color ?? "#52525b" }}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-zinc-900 dark:text-zinc-50">{place.name}</span>
        <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">
          {category?.label}
          {place.address && <> · {place.address}</>}
        </span>
      </span>
    </>
  );
}

/** Desktop hint that "/" focuses search. Decorative: the shortcut is a convenience. */
function SlashHint() {
  return (
    <kbd
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 right-3 hidden size-5 -translate-y-1/2 items-center justify-center rounded-md border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 font-sans text-xs text-zinc-400 dark:text-zinc-500 md:flex"
    >
      /
    </kbd>
  );
}

/** Same look, before the URL is read (Suspense fallback). */
export function SearchBarFallback({ className = "" }: { className?: string }) {
  return (
    <div className={`relative ${className}`}>
      <Icon
        name="search"
        className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
      />
      <input
        type="search"
        disabled
        aria-label="Search places, localities and categories"
        placeholder="Search Bengaluru"
        className="h-11 w-full rounded-full border border-transparent bg-white dark:bg-zinc-900 pr-4 pl-10 text-[15px] shadow-float placeholder:text-zinc-400 dark:placeholder:text-zinc-500 md:h-10 md:rounded-xl md:bg-zinc-100 dark:md:bg-zinc-800 md:shadow-none"
      />
    </div>
  );
}
