import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import PageHeader from "@/components/PageHeader";
import { ApiError, fetchSources } from "@/lib/api/client";
import { formatDate, sourceInfo } from "@/lib/place-format";

export const metadata: Metadata = {
  title: "About the data · BLR Atlas",
  description: "Where BLR Atlas data comes from, its licences, and when it was last imported.",
};

/** PRODUCT.md §4: be transparent about data sources and freshness. */
export default function AboutPage() {
  return (
    <div className="min-h-dvh bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50">
      <PageHeader />
      <main className="motion-safe:animate-fade-up mx-auto max-w-3xl space-y-10 px-4 py-8">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">About the data</h1>
          <p className="text-zinc-700 dark:text-zinc-300">
            BLR Atlas is a map of places in Bengaluru built only from open data. Every place keeps a link to
            where it came from, and nothing is filled in by guesswork: if the source doesn&apos;t say whether a
            café has Wi-Fi, we don&apos;t say either.
          </p>
        </div>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Sources</h2>
          <Suspense fallback={<div aria-hidden="true" className="h-28 animate-pulse rounded-xl bg-zinc-200 dark:bg-zinc-700" />}>
            <SourceList />
          </Suspense>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Map tiles</h2>
          <p className="text-zinc-700 dark:text-zinc-300">
            The base map is served by{" "}
            <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer" className={linkClass}>
              OpenFreeMap
            </a>{" "}
            using the{" "}
            <a href="https://openmaptiles.org" target="_blank" rel="noopener noreferrer" className={linkClass}>
              OpenMapTiles
            </a>{" "}
            schema, drawn from OpenStreetMap data. Their credits are shown on every map.
          </p>
          <p className="text-zinc-700 dark:text-zinc-300">
            The shape of the land comes from{" "}
            <a
              href="https://registry.opendata.aws/terrain-tiles/"
              target="_blank"
              rel="noopener noreferrer"
              className={linkClass}
            >
              Terrain Tiles
            </a>
            : SRTM and GMTED2010 elevation data courtesy of the U.S. Geological Survey, and ETOPO1 from NOAA,
            at true height. Buildings are drawn from their OpenStreetMap outlines and heights; their colours
            and windows are only there to make the city readable, not a record of real buildings. Light and
            sky follow where the sun really is over Bengaluru, and the map turns to night after dusk. Trees
            appear only where a tree is mapped in OpenStreetMap; where no size is tagged, a typical one is
            drawn.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Photos</h2>
          <p className="text-zinc-700 dark:text-zinc-300">
            Photos come from{" "}
            <a href="https://commons.wikimedia.org" target="_blank" rel="noopener noreferrer" className={linkClass}>
              Wikimedia Commons
            </a>
            , and only when OpenStreetMap links a place to them: either directly to a photo, or to the
            place&apos;s{" "}
            <a href="https://www.wikidata.org" target="_blank" rel="noopener noreferrer" className={linkClass}>
              Wikidata
            </a>{" "}
            entry and its chosen image. We never search for photos by name. Each photo shows its author and
            licence and links to its page on Commons. We only use photos in the public domain or under CC BY
            or CC BY-SA. A photo that isn&apos;t of the place (a wrong link, or a close-up of a flower) is
            left out. Most places don&apos;t have a photo yet; adding one on Wikidata or Commons, and the
            link on OpenStreetMap, brings it here.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Descriptions from Wikipedia</h2>
          <p className="text-zinc-700 dark:text-zinc-300">
            Some well-known places show the opening of their English{" "}
            <a href="https://en.wikipedia.org" target="_blank" rel="noopener noreferrer" className={linkClass}>
              Wikipedia
            </a>{" "}
            article, followed the same way: OpenStreetMap links the place to Wikidata, and Wikidata to the
            article. The text is Wikipedia&apos;s, shortened at a sentence end, under CC BY-SA 4.0, with a link
            to the full article. If the Wikidata entry is far from the place, we take the link to be a mistake
            and show nothing.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Neighbourhoods</h2>
          <p className="text-zinc-700 dark:text-zinc-300">
            OpenStreetMap has a complete outline for only one of our neighbourhoods, HSR Layout. The others
            are drawn as a circle around the neighbourhood&apos;s point in OpenStreetMap, and are marked as
            approximate wherever they appear. Each neighbourhood page links to the OpenStreetMap element its
            area comes from.{" "}
            <Link href="/localities" className={linkClass}>
              See all neighbourhoods
            </Link>
            .
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">How we treat the data</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-zinc-700 dark:text-zinc-300">
            <li>Fields a source doesn&apos;t have are left out, never shown as &ldquo;N/A&rdquo; or estimated.</li>
            <li>
              Amenities such as outdoor seating or wheelchair access are shown as OpenStreetMap records them. We
              haven&apos;t checked them in person.
            </li>
            <li>Places without a name in the source aren&apos;t included.</li>
            <li>
              Something wrong or missing? Fix it at the source:{" "}
              <a
                href="https://www.openstreetmap.org/fixthemap"
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                report or edit it on OpenStreetMap
              </a>
              , and it will appear here after the next import.
            </li>
          </ul>
        </section>

        <footer className="border-t border-zinc-200 dark:border-zinc-800 pt-4 text-sm text-zinc-600 dark:text-zinc-400">
          Place and map data{" "}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            © OpenStreetMap contributors
          </a>
          , available under the{" "}
          <a
            href="https://opendatacommons.org/licenses/odbl/"
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            Open Database Licence
          </a>
          .
        </footer>
      </main>
    </div>
  );
}

async function SourceList() {
  let sources;
  try {
    sources = await fetchSources();
  } catch (error) {
    if (error instanceof ApiError) {
      return <p className="text-zinc-600 dark:text-zinc-400">{error.message} Import dates will show here once it&apos;s back.</p>;
    }
    throw error;
  }
  if (sources.length === 0) return <p className="text-zinc-600 dark:text-zinc-400">No data has been imported yet.</p>;

  return (
    <ul className="space-y-3">
      {sources.map((s) => {
        const info = sourceInfo(s.source);
        return (
          <li key={`${s.source}-${s.licence}`} className="rounded-xl bg-white dark:bg-zinc-900 p-4 ring-1 ring-zinc-200 dark:ring-zinc-800">
            <p className="font-medium">{info.name}</p>
            <dl className="mt-2 grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-zinc-500 dark:text-zinc-400">Places</dt>
              <dd className="tabular-nums">{s.place_count.toLocaleString("en-IN")}</dd>
              <dt className="text-zinc-500 dark:text-zinc-400">Licence</dt>
              <dd>
                {info.licenceUrl ? (
                  <a href={info.licenceUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
                    {s.licence}
                  </a>
                ) : (
                  s.licence
                )}
              </dd>
              <dt className="text-zinc-500 dark:text-zinc-400">Attribution</dt>
              <dd>
                {info.copyrightUrl ? (
                  <a href={info.copyrightUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
                    {s.attribution}
                  </a>
                ) : (
                  s.attribution
                )}
              </dd>
              <dt className="text-zinc-500 dark:text-zinc-400">Last imported</dt>
              <dd>{s.last_import ? formatDate(s.last_import.imported_at) : "Not yet"}</dd>
            </dl>
          </li>
        );
      })}
    </ul>
  );
}

const linkClass =
  "rounded-sm underline decoration-zinc-300 dark:decoration-zinc-600 underline-offset-2 hover:decoration-zinc-900 dark:hover:decoration-zinc-100 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none";
