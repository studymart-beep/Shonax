import Link from "next/link";
import type { Pagination as PaginationMeta } from "@shonax/backend/contracts";
import { pageHref, type SearchParams } from "@/lib/pagination";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

export function Pagination({
  pagination,
  basePath,
  params,
}: {
  pagination: PaginationMeta;
  basePath: string;
  params: SearchParams;
}) {
  const { total, limit, offset } = pagination;
  if (total === 0) return null;

  const page = Math.floor(offset / limit) + 1;
  const totalPages = Math.max(Math.ceil(total / limit), 1);
  const start = offset + 1;
  const end = Math.min(offset + limit, total);

  return (
    <div className="flex flex-col gap-3 border-t border-white/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-white/50">
        Showing <span className="text-white/75">{start.toLocaleString()}</span>–
        <span className="text-white/75">{end.toLocaleString()}</span> of{" "}
        <span className="text-white/75">{total.toLocaleString()}</span>
      </p>
      <div className="flex items-center gap-2">
        <PageLink
          href={pageHref(basePath, params, Math.max(page - 1, 1))}
          disabled={page <= 1}
          label="Previous"
          icon="left"
        />
        <span className="px-1 text-xs text-white/50">
          Page {page} of {totalPages}
        </span>
        <PageLink
          href={pageHref(basePath, params, Math.min(page + 1, totalPages))}
          disabled={page >= totalPages}
          label="Next"
          icon="right"
        />
      </div>
    </div>
  );
}

function PageLink({
  href,
  disabled,
  label,
  icon,
}: {
  href: string;
  disabled: boolean;
  label: string;
  icon: "left" | "right";
}) {
  const Icon = icon === "left" ? ChevronLeftIcon : ChevronRightIcon;
  const className =
    "inline-flex h-8 items-center gap-1 rounded-full border border-white/10 px-3 text-xs font-medium transition-colors";

  if (disabled) {
    return (
      <span
        aria-disabled="true"
        className={`${className} cursor-not-allowed text-white/30`}
      >
        {icon === "left" ? <Icon className="h-3.5 w-3.5" /> : null}
        {label}
        {icon === "right" ? <Icon className="h-3.5 w-3.5" /> : null}
      </span>
    );
  }

  return (
    <Link
      href={href}
      className={`${className} text-white/70 hover:bg-white/5 hover:text-white`}
    >
      {icon === "left" ? <Icon className="h-3.5 w-3.5" /> : null}
      {label}
      {icon === "right" ? <Icon className="h-3.5 w-3.5" /> : null}
    </Link>
  );
}
