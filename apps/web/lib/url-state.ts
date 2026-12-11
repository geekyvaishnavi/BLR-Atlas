/** Build `pathname?query`, keeping commas readable in shared links (?categories=cafe,park). */
export function buildHref(pathname: string, params: URLSearchParams): string {
  const query = params.toString().replaceAll("%2C", ",").replaceAll("%2F", "/");
  return query ? `${pathname}?${query}` : pathname;
}

/**
 * Change query params in place, without a server round trip. Next.js picks up
 * native history calls, so useSearchParams() still updates. Replaces the
 * current history entry: filters and map moves don't fill up the back button.
 */
export function replaceSearchParams(mutate: (params: URLSearchParams) => void): void {
  const params = new URLSearchParams(window.location.search);
  mutate(params);
  const href = buildHref(window.location.pathname, params);
  if (href !== window.location.pathname + window.location.search) {
    window.history.replaceState(null, "", href);
  }
}

/** `a,b,,c` → ["a", "b", "c"] without duplicates. */
export function parseList(value: string | null): string[] {
  if (!value) return [];
  return [...new Set(value.split(",").map((s) => s.trim()).filter(Boolean))];
}

export function setOrDelete(params: URLSearchParams, key: string, value: string | null): void {
  if (value) params.set(key, value);
  else params.delete(key);
}
