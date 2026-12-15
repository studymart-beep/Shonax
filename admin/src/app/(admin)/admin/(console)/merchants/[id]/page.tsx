import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type {
  AdminCurrencyCollection,
  PaymentLink,
  Payout,
  Transaction,
} from "@shonax/backend/contracts";
import {
  getAdminMerchant,
  getAdminSettlementBalance,
} from "@/lib/api/client";
import { formatCount, formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { ROUTES } from "@/lib/routes";
import { Notice } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { SectionCard, DetailList } from "@/components/ui/section-card";
import { StatusPill } from "@/components/ui/status-pill";
import { EmptyState } from "@/components/ui/empty-state";
import {
  ActivityIcon,
  BanknoteIcon,
  ChevronLeftIcon,
  CreditCardIcon,
  LayersIcon,
  UsersIcon,
  WalletIcon,
} from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Merchant details",
  description: "SHONAX merchant profile and activity.",
};

export const instant = false;

function Collections({
  collections,
}: {
  collections: AdminCurrencyCollection[] | null | undefined;
}) {
  if (!collections) return <span className="text-white/40">Unavailable</span>;
  if (collections.length === 0)
    return <span className="text-base font-medium text-white/45">No payments yet</span>;

  return (
    <span className="flex flex-wrap gap-1.5">
      {collections.map((collection) => (
        <span
          key={collection.currency}
          title={`Gross ${formatMoney(collection.grossMinor, collection.currency)} · Refunded ${formatMoney(collection.refundedMinor, collection.currency)}`}
          className="rounded-lg bg-white/5 px-2 py-1 text-sm font-semibold text-white ring-1 ring-inset ring-white/10"
        >
          {formatMoney(collection.netMinor, collection.currency)}
        </span>
      ))}
    </span>
  );
}

const linkColumns = (link: PaymentLink) => (
  <div key={link.id} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
    <div className="min-w-0">
      <p className="truncate text-sm text-white/85">{link.title}</p>
      <p className="truncate text-[11px] text-white/40">
        {link.slug ? `/p/${link.slug}` : `/pay/${link.code}`} · {formatDate(link.createdAt)}
      </p>
    </div>
    <div className="flex shrink-0 items-center gap-2">
      <span className="text-xs text-white/60">
        {formatMoney(link.amountMinor, link.currency)}
      </span>
      <StatusPill status={link.status} />
    </div>
  </div>
);

const transactionColumns = (transaction: Transaction) => (
  <div
    key={transaction.id}
    className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
  >
    <div className="min-w-0">
      <p className="truncate font-mono text-xs text-white/80">{transaction.reference}</p>
      <p className="truncate text-[11px] text-white/40">
        {transaction.customerName} · {formatDateTime(transaction.createdAt)}
      </p>
    </div>
    <div className="flex shrink-0 items-center gap-2">
      <span className="text-xs text-white/60">
        {formatMoney(transaction.amountMinor, transaction.currency)}
      </span>
      <StatusPill status={transaction.status} />
    </div>
  </div>
);

const payoutColumns = (payout: Payout) => (
  <div key={payout.id} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
    <div className="min-w-0">
      <p className="truncate font-mono text-xs text-white/80">{payout.reference}</p>
      <p className="truncate text-[11px] text-white/40">
        {formatDate(payout.createdAt)}
      </p>
    </div>
    <div className="flex shrink-0 items-center gap-2">
      <span className="text-xs text-white/60">
        {formatMoney(payout.amountMinor, payout.currency)}
      </span>
      <StatusPill status={payout.status} />
    </div>
  </div>
);

export default async function MerchantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [detail, balance] = await Promise.all([
    getAdminMerchant(id),
    getAdminSettlementBalance(id),
  ]);

  if (!detail.ok) {
    if (detail.status === 404) notFound();
    return (
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <Link
          href={ROUTES.merchants}
          className="inline-flex items-center gap-1 text-xs font-medium text-white/55 hover:text-white"
        >
          <ChevronLeftIcon className="h-3.5 w-3.5" /> Merchants
        </Link>
        <Notice tone="dark" title="Merchant unavailable">
          {detail.message}
        </Notice>
      </div>
    );
  }

  const { merchant, recentPaymentLinks, recentTransactions, recentPayouts, recentActivity } =
    detail.data;
  const totals = merchant.totals;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div>
        <Link
          href={ROUTES.merchants}
          className="inline-flex items-center gap-1 text-xs font-medium text-white/55 hover:text-white"
        >
          <ChevronLeftIcon className="h-3.5 w-3.5" /> Merchants
        </Link>
      </div>

      <PageHeader
        eyebrow="Merchant"
        title={merchant.businessName || merchant.fullName || "Unnamed merchant"}
        description={merchant.email}
        actions={<StatusPill status={merchant.role} />}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Payment links"
          value={totals ? formatCount(totals.linksCount) : "Unavailable"}
          note="Links created by this merchant."
          icon={CreditCardIcon}
        />
        <StatCard
          label="Successful payments"
          value={totals ? formatCount(totals.successfulPayments) : "Unavailable"}
          note="Collected, including later refunds."
          icon={LayersIcon}
          tone="positive"
        />
        <StatCard
          label="Net collected"
          value={<Collections collections={totals?.collections} />}
          note="Per currency, after succeeded refunds."
          icon={WalletIcon}
          tone="positive"
        />
        <StatCard
          label="Last payment"
          value={
            <span className="text-base font-medium">
              {formatDateTime(totals?.lastPaymentAt)}
            </span>
          }
          note="Most recent payment attempt of any status."
          icon={ActivityIcon}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard title="Profile" description="Server-controlled account data.">
          <DetailList
            items={[
              { label: "Email", value: merchant.email || "—" },
              { label: "Full name", value: merchant.fullName || "—" },
              { label: "Business name", value: merchant.businessName || "—" },
              { label: "Account type", value: merchant.accountType || "—" },
              { label: "Trusted role", value: <StatusPill status={merchant.role} /> },
              { label: "Registered", value: formatDate(merchant.createdAt) },
              { label: "Merchant ID", value: <span className="font-mono text-xs">{merchant.id}</span> },
            ]}
          />
        </SectionCard>

        <SectionCard
          title="Settlement balance"
          description="Last 30 days, computed from the merchant's verified report summary."
          actions={<BanknoteIcon className="h-4 w-4 text-white/45" />}
        >
          {!balance.ok ? (
            <Notice tone="dark" title="Balance unavailable">
              {balance.message}
            </Notice>
          ) : (
            <dl className="grid grid-cols-2 gap-4">
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/40">
                  Gross
                </dt>
                <dd className="mt-1 text-lg font-semibold text-white">
                  {formatMoney(balance.data.grossMinor, balance.data.currency)}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/40">
                  Commission
                </dt>
                <dd className="mt-1 text-lg font-semibold text-accent">
                  {formatMoney(balance.data.commissionMinor, balance.data.currency)}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/40">
                  Merchant net
                </dt>
                <dd className="mt-1 text-lg font-semibold text-emerald-300">
                  {formatMoney(balance.data.netMinor, balance.data.currency)}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/40">
                  Successful payments
                </dt>
                <dd className="mt-1 text-lg font-semibold text-white">
                  {formatCount(balance.data.successfulCount)}
                </dd>
              </div>
            </dl>
          )}
          <p className="mt-4 border-t border-white/10 pt-3 text-[11px] leading-5 text-white/40">
            This is a preview from verified records, not a payout. No money is
            moved by viewing it.
          </p>
        </SectionCard>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard title="Recent payment links" description="Newest first.">
          {recentPaymentLinks.length === 0 ? (
            <EmptyState title="No payment links yet" />
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {recentPaymentLinks.map(linkColumns)}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Recent transactions" description="Newest first.">
          {recentTransactions.length === 0 ? (
            <EmptyState title="No transactions yet" />
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {recentTransactions.map(transactionColumns)}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Recent settlements" description="Merchant payout records.">
          {recentPayouts.length === 0 ? (
            <EmptyState title="No settlements yet" />
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {recentPayouts.map(payoutColumns)}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Recent activity" description="Audit events by this merchant.">
          {recentActivity.length === 0 ? (
            <EmptyState title="No recorded activity yet" />
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {recentActivity.map((event) => (
                <li key={event.id} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-white/80">
                      {event.action}
                    </p>
                    <p className="truncate text-[11px] text-white/40">
                      {event.resourceType}
                      {event.resourceId ? ` · ${event.resourceId}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-white/40">
                    {formatDate(event.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3 text-xs text-white/45">
        <UsersIcon className="h-4 w-4 shrink-0" />
        Merchant records are read-only in this console. Use the SHONAX backend
        for any account change so it stays audited.
      </div>
    </div>
  );
}
