import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import type { DashboardNavIcon } from "@/components/shell/dashboard-nav";
import { Badge, Notice } from "@/components/ui/feedback";
import { buttonClasses } from "@/components/ui/button";
import { ShieldCheckIcon } from "@/components/ui/icons";
import { DashboardPageHeader } from "./page-header";

export function ComingSoonPage({
  title,
  description,
  icon: Icon,
  dependencies,
  note,
}: {
  title: string;
  description: string;
  icon: DashboardNavIcon;
  dependencies: string[];
  note?: string;
}) {
  return (
    <div>
      <DashboardPageHeader
        title={title}
        description={description}
        breadcrumbs={[{ label: title }]}
        badge={<Badge tone="accent">Coming soon</Badge>}
      />

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-text">
            <Icon className="h-5 w-5" />
          </span>

          <h2 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-ink">
            This section is being built
          </h2>
          <p className="mt-2 text-sm leading-7 text-ink/65">
            {note ??
              "The page is already part of your workspace navigation, but its payment functionality is not connected yet. It will be enabled once the required backend pieces are in place."}
          </p>

          <div className="mt-5 rounded-2xl border border-line bg-ivory/60 p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/55">
              Required before this section can go live
            </p>
            <ul className="mt-3 space-y-2.5">
              {dependencies.map((dependency, index) => (
                <li
                  key={dependency}
                  className="flex items-start gap-3 text-sm leading-6 text-ink/70"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-semibold text-brand-text ring-1 ring-line">
                    {index + 1}
                  </span>
                  <span>{dependency}</span>
                </li>
              ))}
            </ul>
          </div>

          <Notice tone="info" title="No placeholder data" className="mt-5">
            No sample transactions, customers or financial totals are displayed
            here. The dashboard will only show verified records when this
            feature is connected.
          </Notice>
        </section>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-5">
            <h2 className="text-base font-semibold text-ink">Available now</h2>
            <p className="mt-1 text-xs leading-5 text-ink/60">
              You can continue using the parts of your workspace that are
              already connected.
            </p>
            <div className="mt-4 grid gap-2">
              <Link
                href={ROUTES.dashboard}
                className={buttonClasses("primary", "sm", "w-full")}
              >
                Back to overview
              </Link>
              <Link
                href={ROUTES.dashboardSettings}
                className={buttonClasses("secondary", "sm", "w-full")}
              >
                Account settings
              </Link>
              <Link
                href={ROUTES.dashboardHelp}
                className={buttonClasses("ghost", "sm", "w-full")}
              >
                Help &amp; Support
              </Link>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-white p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-text">
                <ShieldCheckIcon className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  Your workspace stays protected
                </h2>
                <p className="mt-1 text-xs leading-6 text-ink/60">
                  Dashboard routes still validate your session and email
                  verification on the server. Row Level Security continues to
                  restrict profile access to your own record.
                </p>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
