import type { ReactNode } from "react";
import type { Image } from "@/lib/api/types";

type PhotoProps = {
  image: Image;
  /** What the photo shows, for screen readers. */
  alt: string;
  className?: string;
  /** Load straight away (a cover above the fold) instead of when scrolled to. */
  eager?: boolean;
  /** Shape of the image box; the photo is cropped to fill it. */
  aspectClassName?: string;
  /** Drawn over the photo, e.g. a title on a cover. The credit stays below, never covered. */
  children?: ReactNode;
};

const CREDIT_LINK =
  "underline decoration-zinc-300 dark:decoration-zinc-600 underline-offset-2 hover:text-zinc-700 dark:hover:text-zinc-300 hover:decoration-zinc-500 dark:hover:decoration-zinc-400";

/**
 * A photo with its credit underneath: author, licence (linked) and a link to
 * its page on the source. The licences we accept require the credit, so it is
 * part of the component, not optional.
 */
export default function Photo({
  image,
  alt,
  className = "",
  eager = false,
  aspectClassName = "aspect-[3/2]",
  children,
}: PhotoProps) {
  return (
    <figure className={className}>
      <div className={`relative overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800 ring-1 ring-black/5 dark:ring-white/10 ${aspectClassName}`}>
        {/* Third-party host with its own licence; served as-is, no Next.js optimisation. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image.image_url}
          alt={alt}
          width={image.width ?? undefined}
          height={image.height ?? undefined}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className="size-full object-cover"
        />
        {children}
      </div>
      <figcaption className="mt-1.5 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
        Photo: {image.attribution} ·{" "}
        {image.licence_url ? (
          <a href={image.licence_url} target="_blank" rel="noopener noreferrer license" className={CREDIT_LINK}>
            {image.licence}
          </a>
        ) : (
          image.licence
        )}{" "}
        ·{" "}
        <a href={image.source_url} target="_blank" rel="noopener noreferrer" className={CREDIT_LINK}>
          {sourceName(image.source)}
        </a>
      </figcaption>
    </figure>
  );
}

function sourceName(source: string): string {
  return source === "wikimedia_commons" ? "Wikimedia Commons" : "Source";
}
