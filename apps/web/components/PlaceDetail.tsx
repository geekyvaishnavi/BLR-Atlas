"use client";

import { useId, type ReactNode } from "react";
import type { PlaceDetail as Place } from "@/lib/api/types";
import { CATEGORIES } from "@/lib/categories";
import {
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
import type { PlaceDetailState } from "@/lib/use-place-detail";
import Icon, { type IconName } from "./Icon";

type PlaceDetailProps = {
  state: PlaceDetailState;
  onRetry: () => void;
};

/**
 * Details for one place (PRODUCT.md §5.5). A section appears only when the
 * data has it: no "N/A", no placeholders. Source, licence, last updated and
 * directions are always shown.
 */
export default function PlaceDetail({ state, onRetry }: PlaceDetailProps) {
  if (state.status === "loading" || state.status === "idle") return <DetailSkeleton />;
  if (state.status === "not-found") {
    return <p className="text-sm text-zinc-600">This place is no longer in our data.</p>;
  }
  if (state.status === "error") {
    return (
      <div className="space-y-3 text-sm text-zinc-700">
        <p>Couldn&apos;t load this place. {state.message}</p>
        <button
          type="button"
          onClick={onRetry}
          className="rounded-full bg-zinc-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          Retry
        </button>
      </div>
    );
  }
  return <PlaceDetailContent place={state.place} />;
}

function PlaceDetailContent({ place }: { place: Place }) {
  // Rendered in both the desktop panel and the mobile sheet: ids must be unique.
  const id = useId();
  const category = CATEGORIES.find((c) => c.id === place.category);
  const subcategory = subcategoryLabel(place.subcategory);
  const { features, cuisines } = describeAmenities(place.amenities);
  const websites = place.website ? splitValues(place.website) : [];
  const phones = place.phone ? splitValues(place.phone) : [];
  const source = sourceInfo(place.source);
  const firstWebsite = websites.map(websiteHref).find((href) => href !== null) ?? null;

  return (
    <div className="space-y-5 text-sm text-zinc-800">
      <p className="flex items-center gap-2 text-zinc-600">
        {category && (
          <span
            className="flex size-6 items-center justify-center rounded-full text-white"
            style={{ backgroundColor: category.color }}
          >
            <Icon name={category.icon} className="size-3.5" />
          </span>
        )}
        <span>
          {place.category_label}
          {subcategory && <> · {subcategory}</>}
        </span>
      </p>

      <div className="flex flex-wrap gap-2">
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
      </div>

      {place.description && <p className="leading-relaxed">{place.description}</p>}

      <dl className="space-y-3">
        {place.address && (
          <Row icon="pin" label="Address">
            {place.address}
          </Row>
        )}
        {place.opening_hours && (
          <Row icon="clock" label="Opening hours">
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

      {(features.length > 0 || cuisines.length > 0) && (
        <section aria-labelledby={`${id}-amenities`} className="space-y-2">
          <h3 id={`${id}-amenities`} className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
            Amenities
          </h3>
          {features.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {features.map((feature) => (
                <li key={feature} className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs text-zinc-700">
                  {feature}
                </li>
              ))}
            </ul>
          )}
          {cuisines.length > 0 && (
            <p>
              <span className="text-zinc-500">Cuisine: </span>
              {cuisines.join(", ")}
            </p>
          )}
        </section>
      )}

      {place.images.length > 0 && (
        <section aria-labelledby={`${id}-photos`} className="space-y-2">
          <h3 id={`${id}-photos`} className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">
            Photos
          </h3>
          <ul className="space-y-3">
            {place.images.map((image) => (
              <li key={image.image_url}>
                {/* Images come from third-party hosts with their own licences; no Next.js optimisation. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.image_url} alt="" loading="lazy" className="w-full rounded-lg" />
                <p className="mt-1 text-xs text-zinc-500">
                  {image.attribution} · {image.licence}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="space-y-1.5 border-t border-zinc-100 pt-4 text-xs text-zinc-500">
        <p>
          Coordinates:{" "}
          <span className="text-zinc-700 tabular-nums">
            {formatCoordinates(place.latitude, place.longitude)}
          </span>
        </p>
        <p>
          Source:{" "}
          <a href={place.source_url} target="_blank" rel="noopener noreferrer" className={linkClass}>
            View on {source.name}
          </a>
        </p>
        <p>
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
        </p>
        <p title={`When we last checked this place against ${source.name}`}>
          Last updated: <time dateTime={place.last_updated}>{formatDate(place.last_updated)}</time>
        </p>
      </footer>
    </div>
  );
}

const linkClass =
  "text-zinc-900 underline decoration-zinc-300 underline-offset-2 hover:decoration-zinc-900 focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none";

function Row({ icon, label, children }: { icon: IconName; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="pt-0.5 text-zinc-400">
        <Icon name={icon} className="size-4" />
        <span className="sr-only">{label}</span>
      </dt>
      <dd className="min-w-0 flex-1">{children}</dd>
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
      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 focus-visible:outline-none ${
        primary
          ? "bg-zinc-900 text-white hover:bg-zinc-700"
          : "border border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-50"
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
    <div aria-busy="true" aria-label="Loading place details" className="animate-pulse space-y-4">
      <div className="h-4 w-1/3 rounded bg-zinc-200" />
      <div className="flex gap-2">
        <div className="h-9 w-28 rounded-full bg-zinc-200" />
        <div className="h-9 w-24 rounded-full bg-zinc-100" />
      </div>
      <div className="space-y-2">
        <div className="h-3.5 w-full rounded bg-zinc-100" />
        <div className="h-3.5 w-5/6 rounded bg-zinc-100" />
        <div className="h-3.5 w-2/3 rounded bg-zinc-100" />
      </div>
    </div>
  );
}
