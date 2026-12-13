import type { Metadata } from "next";
import Link from "next/link";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { buttonClasses } from "@/components/ui/button";
import { Badge, Notice } from "@/components/ui/feedback";
import { ReceiptIcon } from "@/components/ui/icons";
import { listTransactions } from "@/lib/api/resources";
import { formatDashboardDate, formatMinorCurrency } from "@/lib/dashboard/format";
import { getDisplayFormat } from "@/lib/dashboard/preferences";
import { mapTransaction, paymentStatusLabel } from "@/lib/dashboard/payments";
import { ROUTES } from "@/lib/routes";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Transactions",
  description: "Review your SHONAX payment records.",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 100;

const statusStyles = {
  successful: "bg-brand/[0.07] text-brand-text ring-brand/15",
  pending: "bg-accent-soft text-ink ring-accent/30",
  failed: "bg-ink/5 text-ink/65 ring-ink/10",
  refunded: "bg-ink/5 text-ink/65 ring-ink/10",
  partially_refunded: "bg-ink/5 text-ink/65 ring-ink/10",
  disputed: "bg-accent-soft text-ink ring-accent/30",
  cancelled: "bg-ink/5 text-ink/65 ring-ink/10",
} as const;

export default async function TransactionsPage({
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
  const result = await listTransactions({
    limit: PAGE_SIZE,
    offset,
    ...(status ? { status } : {}),
  });
  const transactions = result.ok ? result.data.map(mapTransaction) : [];
  const total = result.ok ? (result.pagination?.total ?? transactions.length) : transactions.length;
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
    return suffix ? `${ROUTES.dashboardTransactions}?${suffix}` : ROUTES.dashboardTransactions;
  }

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Transactions"
        description="Review every verified payment collected through your workspace."
        breadcrumbs={[{ label: "Transactions" }]}
        badge={
          result.ok ? (
            <Badge tone="neutral">{total} records</Badge>
          ) : (
            <Badge tone="accent">Unavailable</Badge>
          )
        }
      />

      {!result.ok ? (
        <Notice tone="warning" title="Transaction history is unavailable">
          {result.reason === "not_configured"
            ? "This part of SHONAX is temporarily unavailable. Please try again later."
            : result.message}{" "}
          No sample transactions are shown.
        </Notice>
      ) : transactions.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-white px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-text">
            <ReceiptIcon className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-ink">
            No transactions yet
          </h2>
          <p className="mt-2 max-w-md text-sm leading-7 text-ink/60">
            Your first verified payment will appear here. No sample records are
            generated.
          </p>
        </section>
      ) : (
        <>
          <ul className="space-y-2.5 md:hidden">
            {transactions.map((transaction) => (
              <li
                key={transaction.id}
                className="rounded-xl border border-line bg-ivory/40 p-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 break-all font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/55">
                    {transaction.reference}
                  </p>
                  <span
                    className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset ${statusStyles[transaction.status]}`}
                  >
                    {paymentStatusLabel(transaction.status)}
                  </span>
                </div>
                <p className="mt-1 break-words text-sm font-semibold text-ink">
                  {transaction.customerName}
                </p>
                <p className="mt-1 line-clamp-2 break-words text-xs leading-5 text-ink/60">
                  {transaction.description}
                </p>
                <div className="mt-3 flex items-end justify-between gap-3">
                  <p className="text-sm font-semibold text-brand-text">
                    {formatMinorCurrency(transaction.amountMinor, transaction.currency, format)}
                  </p>
                  <p className="text-[11px] text-ink/60">
                    {formatDashboardDate(transaction.createdAt, format)}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto rounded-2xl border border-line bg-white md:block">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-ivory/40 text-[10px] uppercase tracking-[0.12em] text-ink/55">
                <th scope="col" className="px-4 py-3 font-semibold">Reference</th>
                <th scope="col" className="px-4 py-3 font-semibold">Customer</th>
                <th scope="col" className="px-4 py-3 font-semibold">Description</th>
                <th scope="col" className="px-4 py-3 font-semibold">Amount</th>
                <th scope="col" className="px-4 py-3 font-semibold">Date</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {transactions.map((transaction) => (
                <tr key={transaction.id}>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-ink/60">
                    {transaction.reference}
                  </td>
                  <td className="max-w-[12rem] truncate px-4 py-3 font-medium text-ink">
                    {transaction.customerName}
                  </td>
                  <td className="max-w-[16rem] truncate px-4 py-3 text-xs text-ink/60">
                    {transaction.description}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold text-brand-text">
                    {formatMinorCurrency(transaction.amountMinor, transaction.currency, format)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-ink/55">
                    {formatDashboardDate(transaction.createdAt, format)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset ${statusStyles[transaction.status]}`}
                    >
                      {paymentStatusLabel(transaction.status)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </>
      )}

      {result.ok && (totalPages > 1 || offset > 0) ? (
        <nav
          aria-label="Transaction pages"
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

      {result.ok && transactions.length > 0 ? (
        <Notice tone="info" title="Verified records only">
          Only confirmed payments count as successful in SHONAX.
        </Notice>
      ) : null}
    </div>
  );
}
