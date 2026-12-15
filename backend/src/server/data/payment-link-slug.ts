/**
 * Public payment-link slugs.
 *
 * The slug is a human-readable alias for `/p/<slug>`; the stored `code`
 * remains the internal identifier used by checkout APIs and old
 * `/pay/<code>` URLs. Slugs are lowercase ASCII words separated by single
 * hyphens, so they never expose internal ids or programming variables.
 */

export const PAYMENT_LINK_SLUG_MAX_LENGTH = 50;

export function slugifyPaymentLinkTitle(value: string): string {
  const slug = value
    .normalize("NFKD")
    // Strip combining marks so "Café" becomes "cafe".
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, PAYMENT_LINK_SLUG_MAX_LENGTH)
    .replace(/-+$/g, "");

  return slug || "payment-link";
}

/**
 * Pick a free slug. Duplicate titles get `-2`, `-3`, … in a stable order;
 * the database's unique index is the final guard against a race.
 */
export function nextAvailableSlug(
  base: string,
  taken: Iterable<string>,
): string {
  const used = new Set(Array.from(taken, (slug) => slug.toLowerCase()));
  if (!used.has(base)) return base;

  let suffix = 2;
  while (used.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}
