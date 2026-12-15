import { ICON_PATHS, type IconName } from "@/components/Icon";
import type { Image } from "./api/types";

/*
 * Link-preview images (Open Graph, 1200×630), drawn with next/og. Text on
 * the left, the photo on the right, uncovered; its credit sits in the text
 * panel. Without a photo, a large category icon on a tint takes its place.
 */

export const OG_SIZE = { width: 1200, height: 630 };
const PANEL = 560;
// Wikimedia asks clients to identify themselves.
const USER_AGENT = "BLRAtlas-web/0.1 (link previews; open-data map of Bengaluru places)";

export type OgPhoto = { src: string; credit: string };

/** The photo as a data URL with its credit, or null if it can't be fetched. */
export async function ogPhoto(image: Image | undefined): Promise<OgPhoto | null> {
  if (!image) return null;
  try {
    const response = await fetch(image.image_url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(5000),
    });
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !/^image\/(jpeg|png|webp)/.test(type)) return null;
    const data = Buffer.from(await response.arrayBuffer()).toString("base64");
    return {
      src: `data:${type.split(";")[0]};base64,${data}`,
      credit: `Photo: ${image.attribution} · ${image.licence} · Wikimedia Commons`,
    };
  } catch {
    return null;
  }
}

type OgCardProps = {
  kicker: string;
  title: string;
  subtitle?: string | null;
  color: string;
  icon: IconName;
  photo: OgPhoto | null;
};

export function OgCard({ kicker, title, subtitle, color, icon, photo }: OgCardProps) {
  const long = title.length > 34;
  return (
    <div style={{ display: "flex", width: "100%", height: "100%", background: "#ffffff", fontFamily: "sans-serif" }}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: PANEL,
          padding: "56px 56px 44px",
          backgroundImage: `linear-gradient(to bottom, ${color}22, #ffffff 55%)`,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 64,
                height: 64,
                borderRadius: 16,
                background: color,
              }}
            >
              <IconSvg name={icon} size={38} color="#ffffff" />
            </div>
            <div style={{ marginLeft: 18, fontSize: 30, fontWeight: 600, color }}>{kicker}</div>
          </div>
          <div
            style={{
              marginTop: 34,
              fontSize: long ? 54 : 66,
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: -1.5,
              color: "#18181b",
            }}
          >
            {title}
          </div>
          {subtitle && <div style={{ marginTop: 20, fontSize: 28, color: "#52525b" }}>{subtitle}</div>}
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 30, fontWeight: 700, color: "#18181b" }}>
            <div style={{ width: 14, height: 14, borderRadius: 7, background: "#e11d48", marginRight: 12 }} />
            BLR Atlas
          </div>
          <div style={{ marginTop: 6, fontSize: 22, color: "#71717a" }}>Discover Bengaluru, one place at a time</div>
          {photo && <div style={{ marginTop: 14, fontSize: 17, color: "#71717a" }}>{photo.credit}</div>}
        </div>
      </div>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo.src} alt="" width={1200 - PANEL} height={630} style={{ objectFit: "cover" }} />
      ) : (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 1200 - PANEL,
            height: "100%",
            backgroundImage: `linear-gradient(135deg, ${color}33, ${color}11)`,
          }}
        >
          <IconSvg name={icon} size={300} color={`${color}99`} />
        </div>
      )}
    </div>
  );
}

function IconSvg({ name, size, color }: { name: IconName; size: number; color: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICON_PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
