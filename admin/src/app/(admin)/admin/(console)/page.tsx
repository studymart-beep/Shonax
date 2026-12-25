import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@/components/shell/auto-refresh";
import { getAdminAuditLogs, getAdminFinanceSummary, getAdminOverview } from "@/lib/api/client";
import { formatCount, formatDateTime, formatMetadata, formatMoney } from "@/lib/format";
import { Badge, Notice } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { SectionCard } from "@/components/ui/section-card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusPill } from "@/components/ui/status-pill";
import {
  ActivityIcon,
  AlertTriangleIcon,
  BanknoteIcon,
  CreditCardIcon,
  LayersIcon,
  PercentIcon,
  ReceiptIcon,
  ShieldCheckIcon,
  UsersIcon,
  WalletIcon,
} from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Operations overview",
  description: "SHONAX admin operations overview.",
};

export const instant = false;

export default async function AdminDashboardPage() {
  const [overview, summary, activity] = await Promise.all([
    getAdminOverview(),
    getAdminFinanceSummary(),
    getAdminAuditLogs({ limit: 8 }),
  ]);

  const currency = summary.ok ? summary.data.currency : overview.ok ? overview.data.currency : "NGN";
  const money = (minor: number, code = currency) => formatMoney(minor, code);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <AutoRefresh />
      <PageHeader
        eyebrow="Admin overview"
        title="Operations overview."
        description="Platform activity and financial totals from the SHONAX backend. Nothing on this page is mocked."
        actions={<Badge tone="dark">Admin role</Badge>}
      />

      {!overview.ok ? (
        <Notice tone="dark" title="Overview unavailable">
          Platform status could not be loaded from the admin API.
          {overview.code ? ` (${overview.code})` : ""} {overview.message}
        </Notice>
      ) : null}

      {!summary.ok ? (
        <Notice tone="dark" title="Financial totals unavailable">
          {summary.message} Merchant totals, commission and settlement cards
          stay hidden instead of showing invented numbers.
        </Notice>
      ) : null}

      <section aria-labelledby="platform-heading">
        <h2
          id="platform-heading"
          className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45"
        >
          Platform
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Registered merchants"
            value={
              summary.ok
                ? formatCount(summary.data.merchantsTotal)
                : overview.ok
                  ? formatCount(overview.data.users)
                  : "Unavailable"
            }
            note={
              summary.ok
                ? "Profiles without the administrator role."
                : "Financial summary not available; showing all registered profiles."
            }
            icon={UsersIcon}
          />
          <StatCard
            label="Payment links"
            value={
              summary.ok
                ? formatCount(summary.data.paymentLinksTotal)
                : overview.ok
                  ? formatCount(overview.data.activePaymentLinks)
                  : "Unavailable"
            }
            note={
              summary.ok
                ? `${formatCount(overview.ok ? overview.data.activePaymentLinks : 0)} active right now.`
                : "Showing active links only."
            }
            icon={CreditCardIcon}
          />
          <StatCard
            label="Successful payments"
            value={overview.ok ? formatCount(overview.data.successfulPayments) : "Unavailable"}
            note={`Collected payments in ${currency.toUpperCase()}.`}
            icon={ShieldCheckIcon}
            tone="positive"
          />
          <StatCard
            label="Open disputes"
            value={
              summary.ok
                ? formatCount(summary.data.disputesOpenCount)
                : overview.ok
                  ? formatCount(overview.data.openDisputes)
                  : "Unavailable"
            }
            note={
              summary.ok
                ? `${money(summary.data.disputesOpenMinor)} under review or open.`
                : "Disputed amount requires the financial summary."
            }
            icon={AlertTriangleIcon}
            tone={summary.ok && summary.data.disputesOpenCount > 0 ? "warning" : "neutral"}
          />
        </div>
      </section>

      <section aria-labelledby="money-heading">
        <h2
          id="money-heading"
          className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45"
        >
          Money
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Collected by merchants"
            value={summary.ok ? money(summary.data.merchantNetMinor) : "Unavailable"}
            note={
              summary.ok
                ? `Net after ${money(summary.data.merchantRefundedMinor)} refunded.`
                : "Requires the admin aggregates migration."
            }
            icon={WalletIcon}
            tone="positive"
          />
          <StatCard
            label="SHONAX commission accrued"
            value={summary.ok ? money(summary.data.commissionAccruedMinor) : "Unavailable"}
            note="Accrued and invoiced commission not yet settled."
            icon={PercentIcon}
            tone="accent"
          />
          <StatCard
            label="Commission settled"
            value={summary.ok ? money(summary.data.commissionSettledMinor) : "Unavailable"}
            note="Commission marked collected in the ledger."
            icon={ReceiptIcon}
          />
          <StatCard
            label="Refunds succeeded"
            value={summary.ok ? money(summary.data.refundsSucceededMinor) : "Unavailable"}
            note="Succeeded refunds recorded in the ledger."
            icon={LayersIcon}
          />
          <StatCard
            label="Pending settlements"
            value={summary.ok ? money(summary.data.settlementsPendingMinor) : "Unavailable"}
            note={
              summary.ok
                ? `${formatCount(summary.data.settlementsPendingCount)} payout${summary.data.settlementsPendingCount === 1 ? "" : "s"} pending or processing.`
                : "Requires the admin aggregates migration."
            }
            icon={BanknoteIcon}
            tone={summary.ok && summary.data.settlementsPendingCount > 0 ? "warning" : "neutral"}
          />
          <StatCard
            label="Completed settlements"
            value={summary.ok ? money(summary.data.settlementsPaidMinor) : "Unavailable"}
            note={
              summary.ok
                ? `${formatCount(summary.data.settlementsPaidCount)} payout${summary.data.settlementsPaidCount === 1 ? "" : "s"} marked paid.`
                : "Requires the admin aggregates migration."
            }
            icon={BanknoteIcon}
            tone="positive"
          />
          <StatCard
            label="Merchant gross collected"
            value={summary.ok ? money(summary.data.merchantGrossMinor) : "Unavailable"}
            note="Before refunds, per the platform ledger."
            icon={WalletIcon}
          />
          <StatCard
            label="Commission waived"
            value={summary.ok ? money(summary.data.commissionWaivedMinor) : "Unavailable"}
            note="Commission explicitly waived, never counted as earned."
            icon={PercentIcon}
          />
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <SectionCard
          title="Recent platform activity"
          description="Audit events recorded by the backend, newest first."
          actions={
            <Link
              href="/admin/activity"
              className="text-xs font-medium text-accent hover:text-accent-strong"
            >
              View all
            </Link>
          }
        >
          {!activity.ok ? (
            <Notice tone="dark" title="Activity unavailable">
              {activity.message}
            </Notice>
          ) : activity.data.length === 0 ? (
            <EmptyState
              title="No activity recorded yet"
              description="Audit events appear here as merchants and administrators act on the platform."
              icon={<ActivityIcon className="h-5 w-5" />}
            />
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {activity.data.map((event) => (
                <li key={event.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-accent">
                    <ActivityIcon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="truncate text-sm font-medium text-white/85">
                        {event.action}
                      </p>
                      <span className="text-[11px] text-white/40">
                        {formatDateTime(event.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-white/55">
                      {event.actorName || event.actorEmail || event.actorRole}
                      {" · "}
                      {event.resourceType}
                      {event.resourceId ? ` · ${event.resourceId}` : ""}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-white/35">
                      {formatMetadata(event.metadata)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Platform status"
          description="Reported directly by the backend health checks."
        >
          <div className="space-y-3">
            <StatusRow
              label="SHONAX API"
              value={overview.ok ? "Reachable" : "Unavailable"}
              positive={overview.ok}
            />
            <StatusRow
              label="Database"
              value={
                overview.ok
                  ? overview.data.databaseConnected
                    ? "Connected"
                    : "Not connected"
                  : "Unknown"
              }
              positive={overview.ok && overview.data.databaseConnected}
            />
            <StatusRow
              label="Payment provider"
              value={
                overview.ok
                  ? overview.data.provider.configured
                    ? "Configured"
                    : "Not configured"
                  : "Unknown"
              }
              positive={overview.ok && overview.data.provider.configured}
            />
            <StatusRow
              label="Admin authorization"
              value="Server enforced"
              positive
            />
          </div>
          <p className="mt-4 border-t border-white/10 pt-4 text-xs leading-5 text-white/45">
            Totals are labelled in {currency.toUpperCase()}, the platform
            operating currency. Merchant collections are always grouped per
            currency and never added together.
          </p>
        </SectionCard>
      </div>
    </div>
  );
}

function StatusRow({
  label,
  value,
  positive,
}: {
  label: string;
  value: string;
  positive: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
      <span className="text-xs text-white/60">{label}</span>
      <StatusPill
        status={value}
        tone={positive ? "positive" : "warning"}
        label={value}
      />
    </div>
  );
}
