import type { Metadata } from "next";
import Link from "next/link";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { buttonClasses } from "@/components/ui/button";
import { Badge, Notice } from "@/components/ui/feedback";
import { WalletIcon } from "@/components/ui/icons";
import { listPayouts } from "@/lib/api/resources";
import { formatDashboardDate, formatMinorCurrency } from "@/lib/dashboard/format";
import { getDisplayFormat } from "@/lib/dashboard/preferences";
import { ROUTES } from "@/lib/routes";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Payouts",
  description: "Review settlement and payout history for your SHONAX account.",
  robots: { index: false, follow: false },
};

const statusTone = {
  paid: "neutral",
  processing: "accent",
  pending: "accent",
  failed: "muted",
  cancelled: "muted",
} as const;

const PAGE_SIZE = 100;

export default async function PayoutsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireVerifiedUser();
  const params = await searchParams;
  const offsetRaw = Array.isArray(params.offset) ? params.offset[0] : params.offset;
  const offset = Math.max(0, Number.parseInt(offsetRaw ?? "0", 10) || 0);
  const statusRaw = Array.isArray(params.status) ? params.status[0] : params.status;
  const status = statusRaw?.trim() ? statusRaw.trim().slice(0, 40) : undefined;
  const format = await getDisplayFormat();
  const result = await listPayouts({
    limit: PAGE_SIZE,
    offset,
    ...(status ? { status } : {}),
  });
  const payouts = result.ok ? result.data : [];
  const total = result.ok ? (result.pagination?.total ?? payouts.length) : payouts.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasPrev = offset > 0;
  const hasNext = offset + PAGE_SIZE < total;

  function hrefForOffset(nextOffset: number): string {
    const sp = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (key === "offset") continue;
      if (Array.isArray(value)) value.forEach((entry) => sp.append(key, entry));
      else if (value !== undefined) sp.set(key, value);
    }
    if (nextOffset > 0) sp.set("offset", String(nextOffset));
    const suffix = sp.toString();
    return suffix ? `${ROUTES.dashboardPayouts}?${suffix}` : ROUTES.dashboardPayouts;
  }

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Payouts"
        description="Track settlements from collected payments to your payout account."
        breadcrumbs={[{ label: "Payouts" }]}
        badge={
          result.ok ? (
            <Badge tone="neutral">{total} settlements</Badge>
          ) : (
            <Badge tone="accent">Unavailable</Badge>
          )
        }
      />

      {!result.ok ? (
        <Notice tone="warning" title="Payout history is unavailable">
          {result.reason === "not_configured"
            ? "This part of SHONAX is temporarily unavailable. Please try again later."
            : result.message}{" "}
          No estimated balances are displayed.
        </Notice>
      ) : payouts.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-white px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-text">
            <WalletIcon className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-ink">
            No payouts yet
          </h2>
          <p className="mt-2 max-w-md text-sm leading-7 text-ink/60">
            Settlement records will appear after verified collections are
            settled by the platform. No estimated balances are invented.
          </p>
        </section>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-white">
          <ul className="divide-y divide-line">
            {payouts.map((payout) => (
              <li
                key={payout.id}
                className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={statusTone[payout.status]}>{payout.status}</Badge>
                    <span className="font-mono text-[11px] text-ink/55">
                      {payout.reference}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-brand-text">
                    {formatMinorCurrency(payout.amountMinor, payout.currency, format)}
                  </p>
                  <p className="mt-1 text-xs text-ink/55">
                    {payout.periodStart && payout.periodEnd
                      ? `${formatDashboardDate(payout.periodStart, format)} – ${formatDashboardDate(payout.periodEnd, format)}`
                      : `Created ${formatDashboardDate(payout.createdAt, format)}`}
                  </p>
                </div>
                <p className="text-xs text-ink/55">
                  Updated {formatDashboardDate(payout.updatedAt, format)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.ok && (totalPages > 1 || offset > 0) ? (
        <nav
          aria-label="Payout pages"
          className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-xs text-ink/60"
        >
          <span>
            Page {Math.floor(offset / PAGE_SIZE) + 1} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            {hasPrev ? (
              <Link
                href={hrefForOffset(Math.max(0, offset - PAGE_SIZE))}
                className={buttonClasses("secondary", "sm")}
              >
                Previous
              </Link>
            ) : null}
            {hasNext ? (
              <Link
                href={hrefForOffset(offset + PAGE_SIZE)}
                className={buttonClasses("secondary", "sm")}
              >
                Next
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
