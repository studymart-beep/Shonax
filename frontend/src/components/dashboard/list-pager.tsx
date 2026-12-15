import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";

/**
 * Compact Prev/Next pager for server-rendered list pages. It only links to
 * real, existing pages of the same list, so an out-of-range page is never
 * advertised. `baseHref` must not contain its own query string.
 */
export function ListPager({
  baseHref,
  page,
  total,
  pageSize,
  itemLabel,
}: {
  baseHref: string;
  page: number;
  total: number;
  pageSize: number;
  /** Plural noun shown in "12 customers". */
  itemLabel: string;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (totalPages <= 1) return null;

  const href = (target: number) =>
    target <= 1 ? baseHref : `${baseHref}?page=${target}`;

  return (
    <nav
      aria-label={`${itemLabel} pages`}
      className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-xs text-ink/60 sm:flex-row"
    >
      <span>
        Page {page} of {totalPages} · {total} {itemLabel}
      </span>
      <div className="flex items-center gap-1.5">
        {page > 1 ? (
          <Link
            href={href(page - 1)}
            className={buttonClasses("secondary", "sm", "h-8 px-3")}
            aria-label="Previous page"
          >
            <ChevronLeftIcon className="h-4 w-4" />
            Prev
          </Link>
        ) : null}
        {page < totalPages ? (
          <Link
            href={href(page + 1)}
            className={buttonClasses("secondary", "sm", "h-8 px-3")}
            aria-label="Next page"
          >
            Next
            <ChevronRightIcon className="h-4 w-4" />
          </Link>
        ) : null}
      </div>
    </nav>
  );
}
