import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import PageHeader from "@/components/PageHeader";
import { ApiError, fetchLocalities } from "@/lib/api/client";

export const metadata: Metadata = {
  title: "Neighbourhoods · BLR Atlas",
  description: "Explore Bengaluru by neighbourhood: what's in each area, from OpenStreetMap.",
};

export default function LocalitiesPage() {
  return (
    <div className="min-h-dvh bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50">
      <PageHeader />
      <main className="motion-safe:animate-fade-up mx-auto max-w-5xl space-y-6 px-4 py-8">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Neighbourhoods</h1>
          <p className="text-zinc-600 dark:text-zinc-400">What&apos;s in each area, from OpenStreetMap data.</p>
        </div>
        <Suspense fallback={<LocalityGridSkeleton />}>
          <LocalityGrid />
        </Suspense>
      </main>
    </div>
  );
}

async function LocalityGrid() {
  let localities;
  try {
    localities = await fetchLocalities();
  } catch (error) {
    if (error instanceof ApiError) return <p className="text-zinc-600 dark:text-zinc-400">{error.message} Try again shortly.</p>;
    throw error;
  }
  if (localities.length === 0) {
    return <p className="text-zinc-600 dark:text-zinc-400">No neighbourhoods have been imported yet.</p>;
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {localities.map((l, i) => (
        <li
          key={l.slug}
          className="motion-safe:animate-fade-up"
          style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
        >
          <Link
            href={`/localities/${l.slug}`}
            className="flex h-full flex-col gap-1 rounded-xl bg-white dark:bg-zinc-900 p-4 ring-1 ring-zinc-200 dark:ring-zinc-800 transition hover:shadow-float hover:ring-zinc-300 motion-safe:hover:-translate-y-0.5 dark:hover:ring-zinc-600 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none"
          >
            <span className="font-medium">{l.name}</span>
            <span className="text-sm text-zinc-600 dark:text-zinc-400">
              {l.place_count.toLocaleString("en-IN")} {l.place_count === 1 ? "place" : "places"}
              {l.area_kind === "approximate" && " · approximate area"}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function LocalityGridSkeleton() {
  return (
    <ul aria-hidden="true" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i} className="h-[4.5rem] animate-pulse rounded-xl bg-white dark:bg-zinc-900 ring-1 ring-zinc-200 dark:ring-zinc-800" />
      ))}
    </ul>
  );
}
