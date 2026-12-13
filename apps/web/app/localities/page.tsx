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
    <div className="min-h-dvh bg-zinc-50 text-zinc-900">
      <PageHeader />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Neighbourhoods</h1>
          <p className="text-zinc-600">What&apos;s in each area, from OpenStreetMap data.</p>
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
    if (error instanceof ApiError) return <p className="text-zinc-600">{error.message} Try again shortly.</p>;
    throw error;
  }
  if (localities.length === 0) {
    return <p className="text-zinc-600">No neighbourhoods have been imported yet.</p>;
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {localities.map((l) => (
        <li key={l.slug}>
          <Link
            href={`/localities/${l.slug}`}
            className="flex h-full flex-col gap-1 rounded-xl bg-white p-4 ring-1 ring-zinc-200 transition hover:ring-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none"
          >
            <span className="font-medium">{l.name}</span>
            <span className="text-sm text-zinc-600">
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
        <li key={i} className="h-[4.5rem] animate-pulse rounded-xl bg-white ring-1 ring-zinc-200" />
      ))}
    </ul>
  );
}
