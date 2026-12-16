import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import PageHeader from "@/components/PageHeader";
import { PlaceArticle } from "@/components/PlaceDetail";
import { ApiError } from "@/lib/api/client";
import { placeOnMapHref } from "@/lib/locality-links";
import { getPlace, parsePlaceId } from "@/lib/place-data";
import { placeSummary } from "@/lib/place-meta";

export async function generateMetadata(props: PageProps<"/places/[id]">): Promise<Metadata> {
  const id = parsePlaceId((await props.params).id);
  const place = id === null ? null : await getPlace(id).catch(() => null);
  if (!place) return { title: "Place · BLR Atlas" };
  return {
    title: `${place.name} · BLR Atlas`,
    description: placeSummary(place),
    openGraph: { title: place.name, description: placeSummary(place), type: "website" },
  };
}

/**
 * A place's own page: the same details as the map's card, at a link that
 * search engines and link previews can read. "See it on the map" leads back
 * to the map, the heart of the app.
 */
export default function PlacePage(props: PageProps<"/places/[id]">) {
  return (
    <div className="min-h-dvh bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50">
      <PageHeader />
      <main className="motion-safe:animate-fade-up mx-auto max-w-xl px-4 py-6">
        <Suspense fallback={<div aria-hidden="true" className="h-[32rem] animate-pulse rounded-2xl bg-zinc-200 dark:bg-zinc-700" />}>
          <PlaceContent params={props.params} />
        </Suspense>
      </main>
    </div>
  );
}

async function PlaceContent({ params }: { params: PageProps<"/places/[id]">["params"] }) {
  const id = parsePlaceId((await params).id);
  if (id === null) notFound();
  let place;
  try {
    place = await getPlace(id);
  } catch (error) {
    if (error instanceof ApiError) return <p className="text-zinc-600 dark:text-zinc-400">{error.message} Try again shortly.</p>;
    throw error;
  }
  if (!place) notFound();

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl bg-white dark:bg-zinc-900 shadow-sm ring-1 ring-zinc-200 dark:ring-zinc-800">
        <PlaceArticle place={place} />
      </div>
      <Link
        href={placeOnMapHref(place.id, place.longitude, place.latitude)}
        className="flex h-11 items-center justify-center rounded-xl bg-zinc-900 dark:bg-zinc-100 text-sm font-medium text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-300 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900 focus-visible:outline-none"
      >
        See it on the map, with everything around it
      </Link>
    </div>
  );
}
