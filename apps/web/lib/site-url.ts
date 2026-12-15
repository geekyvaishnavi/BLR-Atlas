/**
 * The site's public address, for links that must be absolute (sitemap,
 * robots.txt, link previews). Set NEXT_PUBLIC_SITE_URL in production; on
 * Vercel the production domain is used when it isn't set.
 */
export function siteUrl(): URL {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return new URL(configured);
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return new URL(vercel ? `https://${vercel}` : "http://localhost:3000");
}
