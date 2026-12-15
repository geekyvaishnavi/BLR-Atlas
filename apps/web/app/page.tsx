import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import AtlasShell from "@/components/AtlasShell";
import { getPlace, parsePlaceId } from "@/lib/place-data";
import { placeSummary } from "@/lib/place-meta";

/**
 * A shared map link with a place open (?place=) previews as that place, with
 * its own image; any other link gets the site's.
 */
export async function generateMetadata(props: PageProps<"/">): Promise<Metadata> {
  const raw = (await props.searchParams).place;
  const id = parsePlaceId(typeof raw === "string" ? raw : null);
  const place = id === null ? null : await getPlace(id).catch(() => null);
  if (!place) return {};
  return {
    title: `${place.name} · BLR Atlas`,
    description: placeSummary(place),
    openGraph: {
      title: place.name,
      description: placeSummary(place),
      images: [{ url: `/places/${place.id}/opengraph-image`, width: 1200, height: 630 }],
    },
  };
}

export default function Home() {
  return (
    <>
      <AtlasShell />
      {/* The metadata reads the URL, so it's made per request; the map itself still prerenders. */}
      <Suspense>
        <PerRequestMetadata />
      </Suspense>
    </>
  );
}

async function PerRequestMetadata() {
  await connection();
  return null;
}
