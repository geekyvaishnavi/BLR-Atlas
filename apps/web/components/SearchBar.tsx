"use client";

import Icon from "./Icon";

type SearchBarProps = {
  className?: string;
};

/** Search input shell. Suggestions from the API arrive in Phase 7. */
export default function SearchBar({ className = "" }: SearchBarProps) {
  return (
    <form
      role="search"
      onSubmit={(e) => e.preventDefault()}
      className={`relative ${className}`}
    >
      <label htmlFor="place-search" className="sr-only">
        Search places, localities and categories
      </label>
      <Icon
        name="search"
        className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-zinc-400"
      />
      <input
        id="place-search"
        type="search"
        autoComplete="off"
        placeholder="Search places, localities, categories"
        className="h-11 w-full rounded-full border border-zinc-200 bg-white pr-4 pl-10 text-[15px] text-zinc-900 shadow-sm placeholder:text-zinc-400 focus:border-zinc-400 focus:ring-2 focus:ring-zinc-900/10 focus:outline-none md:h-10 md:shadow-none"
      />
    </form>
  );
}
