/** Build `pathname?query`, keeping commas readable in shared links (?categories=cafe,park). */
export function buildHref(pathname: string, params: URLSearchParams): string {
  const query = params.toString().replaceAll("%2C", ",");
  return query ? `${pathname}?${query}` : pathname;
}
