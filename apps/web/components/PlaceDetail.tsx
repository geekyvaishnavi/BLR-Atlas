"use client";

import Link from "next/link";
import { useId, type CSSProperties, type ReactNode } from "react";
import type { PlaceDetail as Place } from "@/lib/api/types";
import { CATEGORIES } from "@/lib/categories";
import {
  type AmenityTone,
  describeAmenities,
  directionsHref,
  formatCoordinates,
  formatDate,
  phoneHref,
  sourceInfo,
  splitValues,
  subcategoryLabel,
  websiteHref,
  websiteLabel,
} from "@/lib/place-format";
import { placeHref } from "@/lib/place-meta";
import type { PlaceDetailState } from "@/lib/use-place-detail";
import Icon, { type IconName } from "./Icon";
import OpenNow from "./OpenNow";
import Photo from "./Photo";
import PlaceSummary from "./PlaceSummary";
import ShareButton from "./ShareButton";

type PlaceDetailProps = {
  state: PlaceDetailState;
  onRetry: () => void;
  /** Known before the details load (from the map point), so the header shows at once. */
  title: string;
  category: string | null;
};

/**
 * Details for one place (PRODUCT.md §5.5). A section appears only when the
 * data has it: no "N/A", no placeholders. Source, licence, last updated and
 * directions are always shown.
 */
export default function PlaceDetail({ state, onRetry, title, category }: PlaceDetailProps) {
  const place = state.status === "success" ? state.place : null;
  return (
    <article className="text-sm text-zinc-800 dark:text-zinc-200">
      <PlaceHeader
        key={title}
        title={title}
        categoryId={place?.category ?? category}
        categoryLabel={place?.category_label ?? null}
        subcategory={place ? subcategoryLabel(place.subcategory) : null}
        locality={place?.locality ?? null}
      />
      <div className="px-5 pb-5">
        {place ? (
          <>
            <PlaceDetailBody key={place.id} place={place} />
            <Link
              href={placeHref(place.id)}
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 underline decoration-zinc-300 dark:decoration-zinc-600 underline-offset-2 hover:text-zinc-900 dark:hover:text-zinc-50"
            >
              Open this place&apos;s own page
            </Link>
          </>
        ) : state.status === "not-found" ? (
          <p className="text-zinc-600 dark:text-zinc-400">This place is no longer in our data.</p>
        ) : state.status === "error" ? (
          <div className="space-y-3 text-zinc-700 dark:text-zinc-300">
            <p>Couldn&apos;t load this place. {state.message}</p>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-full bg-zinc-900 dark:bg-zinc-100 px-4 py-1.5 text-sm font-medium text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-300 focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900 focus-visible:outline-none"
            >
              Retry
            </button>
          </div>
        ) : (
          <DetailSkeleton />
        )}
      </div>
    </article>
  );
}

/** A loaded place in full, outside the map: the same header and body as the map's card. */
export function PlaceArticle({ place }: { place: Place }) {
  return (
    <article className="text-sm text-zinc-800 dark:text-zinc-200">
      <PlaceHeader
        title={place.name}
        categoryId={place.category}
        categoryLabel={place.category_label}
        subcategory={subcategoryLabel(place.subcategory)}
        locality={place.locality}
        heading="h1"
      />
      <div className="px-5 pb-5">
        <PlaceDetailBody place={place} />
      </div>
    </article>
  );
}

/** Category-tinted header: icon tile, name, category and locality. */
function PlaceHeader({
  title,
  categoryId,
  categoryLabel,
  subcategory,
  locality,
  heading: Heading = "h2",
}: {
  title: string;
  categoryId: string | null;
  categoryLabel: string | null;
  subcategory: string | null;
  locality: string | null;
  /** h1 on the place's own page; h2 in the map's card. */
  heading?: "h1" | "h2";
}) {
  const category = CATEGORIES.find((c) => c.id === categoryId);
  const color = category?.color ?? "#52525b";
  const kind = [categoryLabel ?? category?.label, subcategory].filter(Boolean).join(" · ");
  return (
    <header
      className="px-5 pt-5 pb-4"
      // A wash of the category colour fading into the card.
      style={{ backgroundImage: `linear-gradient(to bottom, ${color}1f, ${color}00)` }}
    >
      <span
        aria-hidden="true"
        className="flex size-11 items-center justify-center rounded-xl text-white shadow-sm ring-4 ring-white/70 motion-safe:animate-pop dark:ring-zinc-900/70"
        style={{ backgroundColor: color }}
      >
        {category ? <Icon name={category.icon} className="size-6" /> : <Icon name="pin" className="size-6" />}
      </span>
      <Heading className="mt-3 pr-8 text-[22px] motion-safe:animate-fade-up leading-tight font-semibold tracking-tight text-balance text-zinc-900 dark:text-zinc-50">
        {title}
      </Heading>
      {(kind || locality) && (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-zinc-600 dark:text-zinc-400">
          {kind && (
            <span className="category-ink font-medium" style={{ "--cat": color } as CSSProperties}>
              {kind}
            </span>
          )}
          {kind && locality && (
            <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-600">
              •
            </span>
          )}
          {locality && (
            <span className="inline-flex items-center gap-1">
              <Icon name="pin" className="size-3.5 text-zinc-400 dark:text-zinc-500" />
              {locality}
            </span>
          )}
        </p>
      )}
    </header>
  );
}

function PlaceDetailBody({ place }: { place: Place }) {
  // Rendered in both the desktop panel and the mobile sheet: ids must be unique.
  const id = useId();
  const { features, cuisines } = describeAmenities(place.amenities);
  const websites = place.website ? splitValues(place.website) : [];
  const phones = place.phone ? splitValues(place.phone) : [];
  const source = sourceInfo(place.source);
  const firstWebsite = websites.map(websiteHref).find((href) => href !== null) ?? null;
  const hasInfo = place.address || place.opening_hours || websites.length > 0 || phones.length > 0;

  const [cover, ...morePhotos] = place.images;

  return (
    <div className="stagger space-y-5">
      {/* Photos lead: they say more about a place at a glance than any field. */}
      {cover && <Photo image={cover} alt={`Photo of ${place.name}`} eager />}

      <div className="flex gap-2">
        <ActionLink href={directionsHref(place.latitude, place.longitude)} icon="directions" primary>
          Directions
        </ActionLink>
        {firstWebsite && (
          <ActionLink href={firstWebsite} icon="globe">
            Website
          </ActionLink>
        )}
        {phones[0] && (
          <ActionLink href={phoneHref(phones[0])} icon="phone" external={false}>
            Call
          </ActionLink>
        )}
        <ShareButton title={place.name} />
      </div>

      {place.description && <p className="text-[15px] leading-relaxed text-zinc-700 dark:text-zinc-300">{place.description}</p>}
      {place.summary && <PlaceSummary summary={place.summary} />}

      {hasInfo && (
        <dl className="divide-y divide-zinc-100 dark:divide-zinc-800 rounded-xl ring-1 ring-zinc-200/80 dark:ring-zinc-800">
          {place.address && (
            <Row icon="pin" label="Address">
              {place.address}
            </Row>
          )}
          {place.opening_hours && (
            <Row icon="clock" label="Opening hours">
              <OpenNow hours={place.weekly_hours} />
              <span className="break-words">{place.opening_hours}</span>
            </Row>
          )}
          {websites.length > 0 && (
            <Row icon="globe" label="Website">
              <ul>
                {websites.map((site) => {
                  const href = websiteHref(site);
                  return (
                    <li key={site} className="break-all">
                      {href ? (
                        <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
                          {websiteLabel(site)}
                        </a>
                      ) : (
                        site
                      )}
                    </li>
                  );
                })}
              </ul>
            </Row>
          )}
          {phones.length > 0 && (
            <Row icon="phone" label="Phone">
              <ul>
                {phones.map((phone) => (
                  <li key={phone}>
                    <a href={phoneHref(phone)} className={linkClass}>
                      {phone}
                    </a>
                  </li>
                ))}
              </ul>
            </Row>
          )}
        </dl>
      )}

      {features.length > 0 && (
        <section aria-labelledby={`${id}-amenities`} className="space-y-2.5">
          <h3 id={`${id}-amenities`} className={sectionHeading}>
            Amenities
          </h3>
          <ul className="flex flex-wrap gap-1.5">
            {features.map((feature) => (
              <li
                key={feature.label}
                className={`inline-flex items-center gap-1 rounded-full py-1 pr-2.5 pl-2 text-xs font-medium ring-1 ${TONE_CLASS[feature.tone]}`}
              >
                {TONE_ICON[feature.tone] && <Icon name={TONE_ICON[feature.tone]!} className="size-3.5" />}
                {feature.label}
              </li>
            ))}
          </ul>
        </section>
      )}

      {cuisines.length > 0 && (
        <section aria-labelledby={`${id}-cuisine`} className="space-y-2.5">
          <h3 id={`${id}-cuisine`} className={sectionHeading}>
            Cuisine
          </h3>
          <ul className="flex flex-wrap gap-1.5">
            {cuisines.map((cuisine) => (
              <li
                key={cuisine}
                className="rounded-full bg-white dark:bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 ring-1 ring-zinc-200 dark:ring-zinc-800"
              >
                {cuisine}
              </li>
            ))}
          </ul>
        </section>
      )}

      {morePhotos.length > 0 && (
        <section aria-labelledby={`${id}-photos`} className="space-y-2.5">
          <h3 id={`${id}-photos`} className={sectionHeading}>
            More photos
          </h3>
          <ul className="space-y-3">
            {morePhotos.map((image) => (
              <li key={image.image_url}>
                <Photo image={image} alt={`Photo of ${place.name}`} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="space-y-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 p-3.5 text-xs text-zinc-500 dark:text-zinc-400">
        <div className="flex items-center justify-between gap-3">
          <span className="font-medium text-zinc-700 dark:text-zinc-300">About this data</span>
          <a
            href={place.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-50 focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none"
          >
            View on {source.name}
            <Icon name="external" className="size-3.5" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt>Licence</dt>
          <dd className="text-zinc-700 dark:text-zinc-300">
            {source.copyrightUrl ? (
              <a href={source.copyrightUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
                {place.attribution}
              </a>
            ) : (
              place.attribution
            )}
            {" · "}
            {source.licenceUrl ? (
              <a href={source.licenceUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
                {place.licence}
              </a>
            ) : (
              place.licence
            )}
          </dd>
          <dt>Updated</dt>
          <dd className="text-zinc-700 dark:text-zinc-300" title={`When we last checked this place against ${source.name}`}>
            <time dateTime={place.last_updated}>{formatDate(place.last_updated)}</time>
          </dd>
          <dt>Coordinates</dt>
          <dd className="text-zinc-700 dark:text-zinc-300 tabular-nums">{formatCoordinates(place.latitude, place.longitude)}</dd>
        </dl>
      </footer>
    </div>
  );
}

const sectionHeading = "text-[13px] font-semibold text-zinc-900 dark:text-zinc-50";

const linkClass =
  "text-zinc-900 dark:text-zinc-50 underline decoration-zinc-300 dark:decoration-zinc-600 underline-offset-2 hover:decoration-zinc-900 dark:hover:decoration-zinc-100 focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:outline-none";

/** Has it reads green, partly amber, doesn't have it muted; the text always says which. */
const TONE_CLASS: Record<AmenityTone, string> = {
  yes: "bg-emerald-50 dark:bg-emerald-400/10 text-emerald-800 dark:text-emerald-300 ring-emerald-600/15 dark:ring-emerald-400/25",
  partly: "bg-amber-50 dark:bg-amber-400/10 text-amber-800 dark:text-amber-300 ring-amber-600/20 dark:ring-amber-400/25",
  no: "bg-zinc-50 dark:bg-zinc-800/60 text-zinc-500 dark:text-zinc-400 ring-zinc-200 dark:ring-zinc-800",
  other: "bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 ring-zinc-200 dark:ring-zinc-800",
};
const TONE_ICON: Record<AmenityTone, IconName | null> = {
  yes: "check",
  partly: "minus",
  no: "close",
  other: null,
};

function Row({ icon, label, children }: { icon: IconName; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 px-3.5 py-3">
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
      >
        <Icon name={icon} className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs text-zinc-500 dark:text-zinc-400">{label}</dt>
        <dd className="mt-0.5 text-zinc-900 dark:text-zinc-50">{children}</dd>
      </div>
    </div>
  );
}

function ActionLink({
  href,
  icon,
  children,
  primary = false,
  external = true,
}: {
  href: string;
  icon: IconName;
  children: ReactNode;
  primary?: boolean;
  external?: boolean;
}) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={`inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-medium transition active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900 focus-visible:outline-none ${
        primary
          ? "bg-[#13203A] text-white shadow-sm hover:bg-[#1d2f52] dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
          : "bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 ring-1 ring-zinc-200 dark:ring-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
      }`}
    >
      <Icon name={icon} className="size-4" />
      {children}
      {external && <span className="sr-only"> (opens in a new tab)</span>}
    </a>
  );
}

function DetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading place details" className="animate-pulse space-y-5">
      <div className="flex gap-2">
        <div className="h-10 flex-1 rounded-xl bg-zinc-200 dark:bg-zinc-700" />
        <div className="h-10 flex-1 rounded-xl bg-zinc-100 dark:bg-zinc-800" />
      </div>
      <div className="space-y-3 rounded-xl p-3.5 ring-1 ring-zinc-100 dark:ring-zinc-800">
        <div className="h-3.5 w-1/4 rounded bg-zinc-100 dark:bg-zinc-800" />
        <div className="h-3.5 w-5/6 rounded bg-zinc-100 dark:bg-zinc-800" />
      </div>
      <div className="flex gap-1.5">
        <div className="h-6 w-24 rounded-full bg-zinc-100 dark:bg-zinc-800" />
        <div className="h-6 w-20 rounded-full bg-zinc-100 dark:bg-zinc-800" />
        <div className="h-6 w-28 rounded-full bg-zinc-100 dark:bg-zinc-800" />
      </div>
    </div>
  );
}
