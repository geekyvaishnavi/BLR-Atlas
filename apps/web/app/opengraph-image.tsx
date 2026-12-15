import { ImageResponse } from "next/og";
import { OG_SIZE, OgCard } from "@/lib/og-card";

export const alt = "BLR Atlas: every place in Bengaluru on one map";
export const size = OG_SIZE;
export const contentType = "image/png";

/** The link preview for the site, and for any page without its own. */
export default function Image() {
  return new ImageResponse(
    <OgCard
      kicker="Bengaluru"
      title="Every place on one map"
      subtitle="Cafes, parks, lakes, museums and more, from open data"
      color="#0891b2"
      icon="pin"
      photo={null}
    />,
    size,
  );
}
