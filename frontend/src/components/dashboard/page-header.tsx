import Link from "next/link";
import type { ReactNode } from "react";
import { ROUTES } from "@/lib/routes";

export type DashboardBreadcrumb = {
  label: string;
  href?: string;
};

export function DashboardPageHeader({
  title,
  description,
  eyebrow,
  breadcrumbs,
  badge,
  actions,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  breadcrumbs?: DashboardBreadcrumb[];
  badge?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {breadcrumbs && breadcrumbs.length > 0 ? (
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-ink/60">
              <li>
                <Link
                  href={ROUTES.dashboard}
                  className="transition-colors hover:text-brand-text"
                >
                  Dashboard
                </Link>
              </li>
              {breadcrumbs.map((crumb) => (
                <li key={crumb.label} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="text-ink/30">
                    /
                  </span>
                  {crumb.href ? (
                    <Link
                      href={crumb.href}
                      className="transition-colors hover:text-brand-text"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span aria-current="page" className="text-ink/70">
                      {crumb.label}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        ) : eyebrow ? (
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/60">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            {eyebrow}
          </p>
        ) : null}

        <h1 className="mt-2 break-words text-2xl font-semibold tracking-[-0.03em] text-brand-text sm:text-3xl">
          {title}
        </h1>

        {description ? (
          <p className="mt-2 max-w-2xl text-sm leading-7 text-ink/65">
            {description}
          </p>
        ) : null}
      </div>

      {badge || actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
          {badge}
          {actions}
        </div>
      ) : null}
    </div>
  );
}
