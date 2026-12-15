import { ImageResponse } from "next/og";
import { CATEGORIES } from "@/lib/categories";
import { OG_SIZE, OgCard, ogPhoto } from "@/lib/og-card";
import { getPlace, parsePlaceId } from "@/lib/place-data";
import { subcategoryLabel } from "@/lib/place-format";

export const alt = "A place in Bengaluru on BLR Atlas";
export const size = OG_SIZE;
export const contentType = "image/png";

/** The link preview for a place: its name, kind, area and photo. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const id = parsePlaceId((await params).id);
  const place = id === null ? null : await getPlace(id).catch(() => null);
  const category = CATEGORIES.find((c) => c.id === place?.category);
  if (!place || !category) return siteCard();
  const kind = [place.category_label, subcategoryLabel(place.subcategory)].filter(Boolean).join(" · ");
  return new ImageResponse(
    <OgCard
      kicker={kind}
      title={place.name}
      subtitle={place.locality ? `${place.locality}, Bengaluru` : "Bengaluru"}
      color={category.color}
      icon={category.icon}
      photo={await ogPhoto(place.images[0])}
    />,
    size,
  );
}

function siteCard() {
  return new ImageResponse(
    <OgCard kicker="Bengaluru" title="BLR Atlas" subtitle="Every place on one map" color="#0891b2" icon="pin" photo={null} />,
    size,
  );
}
