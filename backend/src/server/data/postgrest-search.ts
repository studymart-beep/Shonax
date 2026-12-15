/**
 * Make a user-supplied search term safe to interpolate into a PostgREST
 * filter expression such as `or(title.ilike.%term%,code.ilike.%term%)`.
 *
 * PostgREST parses commas, parentheses, double quotes and backslashes as
 * filter syntax. A merchant typing `Smith, John` would otherwise produce an
 * invalid filter and the whole list request would fail with a database error
 * instead of returning search results.
 *
 * `%` and `_` are deliberately kept: they are ordinary LIKE wildcards and
 * only ever broaden a query that is already scoped to the caller's rows.
 */
export function sanitizePostgrestSearch(value: string): string {
  return value
    .replace(/[,()"\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
