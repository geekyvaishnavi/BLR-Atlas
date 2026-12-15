import { ImageResponse } from "next/og";
import { OG_SIZE, OgCard, ogPhoto } from "@/lib/og-card";
import { getLocality } from "@/lib/place-data";

export const alt = "A Bengaluru neighbourhood on BLR Atlas";
export const size = OG_SIZE;
export const contentType = "image/png";

/** The link preview for a neighbourhood: its name, place count and cover photo. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const locality = await getLocality((await params).slug).catch(() => null);
  return new ImageResponse(
    <OgCard
      kicker="Neighbourhood"
      title={locality?.name ?? "Bengaluru"}
      subtitle={
        locality ? `${locality.place_count.toLocaleString("en-IN")} places on the map` : "Neighbourhoods on BLR Atlas"
      }
      color="#0f766e"
      icon="pin"
      photo={await ogPhoto(locality?.images[0])}
    />,
    size,
  );
}
