/** Small helpers for server-rendered admin list pages. */

export const PAGE_SIZE = 20;

export type SearchParams = Record<string, string | string[] | undefined>;

export function readParam(
  params: SearchParams,
  key: string,
): string | undefined {
  const value = params[key];
  const first = Array.isArray(value) ? value[0] : value;
  const trimmed = first?.trim();
  return trimmed ? trimmed : undefined;
}

export function readPositiveInt(
  params: SearchParams,
  key: string,
  fallback = 1,
): number {
  const raw = readParam(params, key);
  const parsed = raw ? Number(raw) : NaN;
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function pageOffset(page: number, limit = PAGE_SIZE): number {
  return Math.max(page - 1, 0) * limit;
}

/** Keep the current filters but replace the page number. */
export function pageHref(
  basePath: string,
  params: SearchParams,
  page: number,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key === "page") continue;
    const first = Array.isArray(value) ? value[0] : value;
    if (first) search.set(key, first);
  }
  if (page > 1) search.set("page", String(page));
  const serialized = search.toString();
  return serialized ? `${basePath}?${serialized}` : basePath;
}
