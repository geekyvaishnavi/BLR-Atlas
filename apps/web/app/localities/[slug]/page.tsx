import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import CategoryBars from "@/components/CategoryBars";
import LocalityMapLoader from "@/components/LocalityMapLoader";
import LocalityPlaceList from "@/components/LocalityPlaceList";
import PageHeader from "@/components/PageHeader";
import Photo from "@/components/Photo";
import { ApiError, fetchLocality, fetchPlaces } from "@/lib/api/client";
import { describeArea, localityOnMapHref } from "@/lib/locality-links";
import { getLocality } from "@/lib/place-data";
import { formatDate } from "@/lib/place-format";

export async function generateMetadata(props: PageProps<"/localities/[slug]">): Promise<Metadata> {
  const locality = await getLocality((await props.params).slug).catch(() => null);
  if (!locality) {
    return { title: "Neighbourhood · BLR Atlas", description: "Places in a Bengaluru neighbourhood." };
  }
  const description = `${locality.place_count.toLocaleString("en-IN")} places in ${locality.name}, Bengaluru: cafes, restaurants, parks and more on one map.`;
  return { title: `${locality.name} · BLR Atlas`, description, openGraph: { title: locality.name, description } };
}

export default function LocalityPage(props: PageProps<"/localities/[slug]">) {
  return (
    <div className="min-h-dvh bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50">
      <PageHeader />
      <main className="motion-safe:animate-fade-up mx-auto max-w-5xl px-4 py-6">
        <Link
          href="/localities"
          className="text-sm text-zinc-600 dark:text-zinc-400 underline decoration-zinc-300 dark:decoration-zinc-600 underline-offset-2 hover:text-zinc-900 dark:hover:text-zinc-50"
        >
          All neighbourhoods
        </Link>
        <Suspense fallback={<LocalitySkeleton />}>
          <LocalityContent params={props.params} />
        </Suspense>
      </main>
    </div>
  );
}

async function LocalityContent({ params }: { params: PageProps<"/localities/[slug]">["params"] }) {
  const { slug } = await params;
  let locality, places;
  try {
    locality = await fetchLocality(slug);
    places = await fetchPlaces({ bbox: locality.bbox, categories: [], locality: slug });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    if (error instanceof ApiError) return <p className="mt-6 text-zinc-600 dark:text-zinc-400">{error.message} Try again shortly.</p>;
    throw error;
  }
  const approximate = locality.area_kind === "approximate";
  const [cover] = locality.images;
  const updated = formatDate(locality.last_updated);

  return (
    <div className="mt-3 space-y-6">
      {cover ? (
        <Photo image={cover} alt={`Photo of ${locality.name}`} eager aspectClassName="aspect-[16/9] md:aspect-[3/1]">
          {/* The name over the photo, on a dark fade so it stays readable on any photo. */}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent px-5 pt-16 pb-4 text-white">
            <LocalityTitle name={locality.name} count={locality.place_count} />
          </div>
        </Photo>
      ) : (
        <div className="text-zinc-900 dark:text-zinc-50 [&_p]:text-zinc-600">
          <LocalityTitle name={locality.name} count={locality.place_count} />
        </div>
      )}

      <section aria-label="Map" className="space-y-2">
        <div className="relative h-[22rem] overflow-hidden rounded-xl ring-1 ring-zinc-200 dark:ring-zinc-800 md:h-[28rem]">
          <LocalityMapLoader area={locality.area} approximate={approximate} bbox={locality.bbox} places={places} />
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
          <p className={approximate ? "text-amber-800 dark:text-amber-300" : "text-zinc-600 dark:text-zinc-400"}>{describeArea(locality)}</p>
          <Link
            href={localityOnMapHref(locality.slug, locality.centre)}
            className="font-medium text-zinc-900 dark:text-zinc-50 underline decoration-zinc-300 dark:decoration-zinc-600 underline-offset-2 hover:decoration-zinc-900 dark:hover:decoration-zinc-100"
          >
            Open on the main map
          </Link>
        </div>
      </section>

      {locality.category_counts.length > 0 ? (
        <>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">What&apos;s here</h2>
            <div className="rounded-xl bg-white dark:bg-zinc-900 p-4 ring-1 ring-zinc-200 dark:ring-zinc-800">
              <CategoryBars counts={locality.category_counts} />
            </div>
          </section>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Places</h2>
            <div className="bg-white dark:bg-zinc-900">
              <LocalityPlaceList counts={locality.category_counts} places={places} />
            </div>
            {places.truncated && <p className="text-sm text-zinc-600 dark:text-zinc-400">Showing the first {places.features.length} places.</p>}
          </section>
        </>
      ) : (
        <p className="text-zinc-600 dark:text-zinc-400">No places from our data sources fall in this area yet.</p>
      )}

      <footer className="border-t border-zinc-200 dark:border-zinc-800 pt-4 text-xs text-zinc-500 dark:text-zinc-400">
        Area from{" "}
        <a href={locality.source_url} target="_blank" rel="noopener" className="underline underline-offset-2">
          OpenStreetMap {locality.source_id}
        </a>
        , {locality.attribution}, {locality.licence}. Updated {updated}.
      </footer>
    </div>
  );
}

function LocalityTitle({ name, count }: { name: string; count: number }) {
  return (
    <div className="space-y-1">
      <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{name}</h1>
      <p className="opacity-90">
        {count.toLocaleString("en-IN")} {count === 1 ? "place" : "places"} on BLR Atlas
      </p>
    </div>
  );
}

function LocalitySkeleton() {
  return (
    <div aria-hidden="true" className="mt-3 space-y-6">
      <div className="h-8 w-48 animate-pulse rounded bg-zinc-200 dark:bg-zinc-700" />
      <div className="h-[22rem] animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-700 md:h-[28rem]" />
      <div className="h-40 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-700" />
    </div>
  );
}
