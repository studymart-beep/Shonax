import type { Metadata } from "next";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { ListPager } from "@/components/dashboard/list-pager";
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

const PAGE_SIZE = 25;

const statusTone = {
  paid: "neutral",
  processing: "accent",
  pending: "accent",
  failed: "muted",
  cancelled: "muted",
} as const;

export default async function PayoutsPage({
  searchParams,
}: {
  searchParams?: Promise<{ page?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const [, format, result] = await Promise.all([
    requireVerifiedUser(),
    getDisplayFormat(),
    listPayouts({ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }),
  ]);
  const payouts = result.ok ? result.data : [];
  const total = result.ok ? (result.pagination?.total ?? payouts.length) : 0;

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
                  {payout.adjustmentsMinor ? (
                    <p className="mt-1 text-xs text-ink/60">
                      Ledger adjustment{" "}
                      {formatMinorCurrency(payout.adjustmentsMinor, payout.currency, format)} ·
                      effective{" "}
                      {formatMinorCurrency(
                        payout.amountMinor + payout.adjustmentsMinor,
                        payout.currency,
                        format,
                      )}
                    </p>
                  ) : null}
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

      <ListPager
        baseHref={ROUTES.dashboardPayouts}
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
        itemLabel="settlements"
      />
    </div>
  );
}
