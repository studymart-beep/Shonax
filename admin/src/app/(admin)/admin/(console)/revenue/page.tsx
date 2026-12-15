import type { Metadata } from "next";
import Link from "next/link";
import type {
  AdminCommission,
  AdminDispute,
  AdminRefund,
} from "@shonax/backend/contracts";
import {
  getAdminCommissions,
  getAdminDisputes,
  getAdminFinanceSummary,
  getAdminRefunds,
  getAdminSettings,
} from "@/lib/api/client";
import {
  formatCount,
  formatDate,
  formatMoney,
  formatPercentFromBps,
} from "@/lib/format";
import { merchantDetailRoute } from "@/lib/routes";
import { Notice } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { SectionCard } from "@/components/ui/section-card";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusPill } from "@/components/ui/status-pill";
import {
  AlertTriangleIcon,
  PercentIcon,
  ReceiptIcon,
  ScaleIcon,
  WalletIcon,
} from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Revenue & commission",
  description: "SHONAX commission ledger, refunds and disputes.",
};

export const instant = false;

const commissionColumns: DataTableColumn<AdminCommission>[] = [
  {
    key: "merchant",
    header: "Merchant",
    render: (commission) => (
      <Link
        href={merchantDetailRoute(commission.ownerId)}
        className="text-xs font-medium text-white/80 hover:text-accent"
      >
        {commission.ownerName}
      </Link>
    ),
  },
  {
    key: "payment",
    header: "Payment",
    render: (commission) => (
      <span className="font-mono text-[11px] text-white/45">
        {commission.paymentId.slice(0, 8)}…
      </span>
    ),
  },
  {
    key: "rate",
    header: "Rate",
    align: "right",
    render: (commission) => (
      <span className="text-xs text-white/60">
        {formatPercentFromBps(commission.rateBps)}
      </span>
    ),
  },
  {
    key: "amount",
    header: "Commission",
    align: "right",
    render: (commission) => (
      <span className="whitespace-nowrap text-xs font-medium text-accent">
        {formatMoney(commission.amountMinor, commission.currency)}
      </span>
    ),
  },
  {
    key: "status",
    header: "Status",
    render: (commission) => <StatusPill status={commission.status} />,
  },
  {
    key: "created",
    header: "Date",
    render: (commission) => (
      <span className="whitespace-nowrap text-[11px] text-white/45">
        {formatDate(commission.createdAt)}
      </span>
    ),
  },
];

const refundColumns: DataTableColumn<AdminRefund>[] = [
  {
    key: "merchant",
    header: "Merchant",
    render: (refund) => (
      <Link
        href={merchantDetailRoute(refund.ownerId)}
        className="text-xs font-medium text-white/80 hover:text-accent"
      >
        {refund.ownerName}
      </Link>
    ),
  },
  {
    key: "payment",
    header: "Payment",
    render: (refund) => (
      <span className="font-mono text-[11px] text-white/45">
        {refund.paymentId.slice(0, 8)}…
      </span>
    ),
  },
  {
    key: "amount",
    header: "Amount",
    align: "right",
    render: (refund) => (
      <span className="whitespace-nowrap text-xs text-white/75">
        {formatMoney(refund.amountMinor, refund.currency)}
      </span>
    ),
  },
  {
    key: "status",
    header: "Status",
    render: (refund) => <StatusPill status={refund.status} />,
  },
  {
    key: "date",
    header: "Date",
    render: (refund) => (
      <span className="whitespace-nowrap text-[11px] text-white/45">
        {formatDate(refund.createdAt)}
      </span>
    ),
  },
];

const disputeColumns: DataTableColumn<AdminDispute>[] = [
  {
    key: "merchant",
    header: "Merchant",
    render: (dispute) => (
      <Link
        href={merchantDetailRoute(dispute.ownerId)}
        className="text-xs font-medium text-white/80 hover:text-accent"
      >
        {dispute.ownerName}
      </Link>
    ),
  },
  {
    key: "amount",
    header: "Amount",
    align: "right",
    render: (dispute) => (
      <span className="whitespace-nowrap text-xs text-white/75">
        {formatMoney(dispute.amountMinor, dispute.currency)}
      </span>
    ),
  },
  {
    key: "status",
    header: "Status",
    render: (dispute) => <StatusPill status={dispute.status} />,
  },
  {
    key: "reason",
    header: "Reason",
    render: (dispute) => (
      <span className="text-xs text-white/55">{dispute.reason || "—"}</span>
    ),
  },
  {
    key: "opened",
    header: "Opened",
    render: (dispute) => (
      <span className="whitespace-nowrap text-[11px] text-white/45">
        {formatDate(dispute.openedAt)}
      </span>
    ),
  },
];

export default async function RevenuePage() {
  const [summary, settings, commissions, refunds, disputes] = await Promise.all([
    getAdminFinanceSummary(),
    getAdminSettings(),
    getAdminCommissions({ limit: 10 }),
    getAdminRefunds({ limit: 8 }),
    getAdminDisputes({ limit: 8 }),
  ]);

  const currency = summary.ok ? summary.data.currency : "USD";
  const rate = settings.ok
    ? formatPercentFromBps(settings.data.commissionRateBps)
    : "1%";

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        eyebrow="Revenue & commission"
        title="What SHONAX actually earned."
        description={`Commission ledger, refunds and disputes. The configured platform commission is ${rate} of each collected payment.`}
      />

      {!summary.ok ? (
        <Notice tone="dark" title="Commission summary unavailable">
          {summary.message}
        </Notice>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Commission accrued"
            value={formatMoney(summary.data.commissionAccruedMinor, currency)}
            note="Accrued or invoiced, not yet settled."
            icon={PercentIcon}
            tone="accent"
          />
          <StatCard
            label="Commission settled"
            value={formatMoney(summary.data.commissionSettledMinor, currency)}
            note="Marked collected in the commission ledger."
            icon={WalletIcon}
            tone="positive"
          />
          <StatCard
            label="Commission waived"
            value={formatMoney(summary.data.commissionWaivedMinor, currency)}
            note="Never counted as earned revenue."
            icon={ScaleIcon}
          />
          <StatCard
            label="Merchant refunds"
            value={formatMoney(summary.data.refundsSucceededMinor, currency)}
            note="Succeeded refunds in the ledger."
            icon={ReceiptIcon}
          />
          <StatCard
            label="Open disputes"
            value={formatCount(summary.data.disputesOpenCount)}
            note={`${formatMoney(summary.data.disputesOpenMinor, currency)} under review or open.`}
            icon={AlertTriangleIcon}
            tone={summary.data.disputesOpenCount > 0 ? "warning" : "neutral"}
          />
          <StatCard
            label="Merchant gross collected"
            value={formatMoney(summary.data.merchantGrossMinor, currency)}
            note="Collected payments before refunds."
            icon={WalletIcon}
          />
          <StatCard
            label="Merchant net collected"
            value={formatMoney(summary.data.merchantNetMinor, currency)}
            note="After succeeded refunds."
            icon={WalletIcon}
            tone="positive"
          />
          <StatCard
            label="Commission rate"
            value={rate}
            note={
              settings.ok
                ? "Read from platform settings."
                : "Platform settings unavailable; product rate is 1%."
            }
            icon={PercentIcon}
          />
        </div>
      )}

      <SectionCard
        title="Commission ledger"
        description="One accrual row per collected payment. Failed or cancelled payments never appear here."
      >
        {!commissions.ok ? (
          <Notice tone="dark" title="Commission ledger unavailable">
            {commissions.message}
          </Notice>
        ) : (
          <DataTable
            rows={commissions.data}
            columns={commissionColumns}
            rowKey={(commission) => commission.id}
            empty={
              <EmptyState
                title="No commission accrued yet"
                description="Commission rows appear after successful payments."
                icon={<PercentIcon className="h-5 w-5" />}
              />
            }
          />
        )}
      </SectionCard>

      <div className="grid gap-5 xl:grid-cols-2">
        <SectionCard
          title="Refunds"
          description="Succeeded refunds reduce merchant allocation; they never create commission."
        >
          {!refunds.ok ? (
            <Notice tone="dark" title="Refunds unavailable">
              {refunds.message}
            </Notice>
          ) : (
            <DataTable
              rows={refunds.data}
              columns={refundColumns}
              rowKey={(refund) => refund.id}
              empty={<EmptyState title="No refunds recorded" />}
            />
          )}
        </SectionCard>

        <SectionCard
          title="Disputes"
          description="Chargebacks and disputes tracked against payments."
        >
          {!disputes.ok ? (
            <Notice tone="dark" title="Disputes unavailable">
              {disputes.message}
            </Notice>
          ) : (
            <DataTable
              rows={disputes.data}
              columns={disputeColumns}
              rowKey={(dispute) => dispute.id}
              empty={<EmptyState title="No disputes recorded" />}
            />
          )}
        </SectionCard>
      </div>

      <p className="rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3 text-xs leading-5 text-white/45">
        Revenue figures come from the platform commission, refund and dispute
        ledgers. They are never calculated from unsuccessful payments, and
        provider webhook events never establish revenue on their own.
      </p>
    </div>
  );
}
