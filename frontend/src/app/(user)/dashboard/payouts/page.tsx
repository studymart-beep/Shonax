import type { Metadata } from "next";
import { AutoRefresh } from "@/components/dashboard/auto-refresh";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { ListPager } from "@/components/dashboard/list-pager";
import { Badge, Notice } from "@/components/ui/feedback";
import { WalletIcon } from "@/components/ui/icons";
import { listPayouts } from "@/lib/api/resources";
import {
  formatDashboardDate,
  formatMinorCurrency,
} from "@/lib/dashboard/format";
import { getDisplayFormat } from "@/lib/dashboard/preferences";
import { ROUTES } from "@/lib/routes";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Payouts",
  description: "Review settlement and payout history for your SHONAX account.",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 25;

const statusMeta: Record<
  string,
  { label: string; tone: "neutral" | "accent" | "muted" }
> = {
  paid: { label: "Successful", tone: "neutral" },
  processing: { label: "Processing", tone: "accent" },
  pending: { label: "Pending", tone: "accent" },
  failed: { label: "Failed", tone: "muted" },
  cancelled: { label: "Cancelled", tone: "muted" },
};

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
      <AutoRefresh />
      <DashboardPageHeader
        title="Payouts"
        description="Settlement records paid to your connected bank account."
        breadcrumbs={[{ label: "Payouts" }]}
        badge={
          result.ok ? (
            <Badge tone="neutral">
              {total} settlement{total === 1 ? "" : "s"}
            </Badge>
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
            Settlement records appear here after verified collections are
            settled to your bank account. A successful customer payment is not
            shown as a payout.
          </p>
        </section>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-white">
          <ul className="divide-y divide-line">
            {payouts.map((payout) => {
              const meta = statusMeta[payout.status] ?? {
                label: payout.status,
                tone: "muted" as const,
              };
              const adjustments = payout.adjustmentsMinor ?? 0;
              const effectiveAmount = payout.amountMinor + adjustments;

              return (
                <li key={payout.id} className="p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        <span className="font-mono text-[11px] text-ink/55">
                          {payout.reference}
                        </span>
                      </div>

                      <p className="mt-2 text-lg font-semibold text-brand-text">
                        {formatMinorCurrency(
                          effectiveAmount,
                          payout.currency,
                          format,
                        )}
                      </p>

                      <dl className="mt-3 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
                        <div>
                          <dt className="text-ink/45">Bank account</dt>
                          <dd className="mt-0.5 text-ink/75">
                            {payout.bankName
                              ? `${payout.bankName} · ${payout.bankAccountNumber ?? ""}`
                              : payout.destinationRecorded
                                ? "No settlement account connected"
                                : "Settlement destination not recorded"}
                            {payout.accountName ? (
                              <span className="block text-ink/50">
                                {payout.accountName}
                              </span>
                            ) : null}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-ink/45">Settlement period</dt>
                          <dd className="mt-0.5 text-ink/75">
                            {payout.periodStart && payout.periodEnd
                              ? `${formatDashboardDate(payout.periodStart, format)} – ${formatDashboardDate(payout.periodEnd, format)}`
                              : "Not recorded"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-ink/45">
                            {payout.status === "paid" ? "Settled" : "Updated"}
                          </dt>
                          <dd className="mt-0.5 text-ink/75">
                            {formatDashboardDate(payout.updatedAt, format)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-ink/45">Provider reference</dt>
                          <dd className="mt-0.5 break-all font-mono text-[11px] text-ink/75">
                            {payout.providerPayoutId ||
                              payout.provider ||
                              "Not recorded"}
                          </dd>
                        </div>
                        {adjustments !== 0 ? (
                          <div>
                            <dt className="text-ink/45">Adjustments</dt>
                            <dd className="mt-0.5 text-ink/75">
                              {formatMinorCurrency(
                                adjustments,
                                payout.currency,
                                format,
                              )}
                            </dd>
                          </div>
                        ) : null}
                      </dl>
                    </div>

                    <p className="shrink-0 text-xs text-ink/45">
                      Created {formatDashboardDate(payout.createdAt, format)}
                    </p>
                  </div>
                </li>
              );
            })}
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
