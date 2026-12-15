import type { Metadata } from "next";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { ListPager } from "@/components/dashboard/list-pager";
import { Badge, Notice } from "@/components/ui/feedback";
import { ReceiptIcon } from "@/components/ui/icons";
import { listTransactions } from "@/lib/api/resources";
import { formatDashboardDate, formatMinorCurrency } from "@/lib/dashboard/format";
import { getDisplayFormat } from "@/lib/dashboard/preferences";
import { mapTransaction } from "@/lib/dashboard/payments";
import { ROUTES } from "@/lib/routes";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Transactions",
  description: "Review your SHONAX payment records.",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 25;

const statusStyles = {
  successful: "bg-brand/[0.07] text-brand-text ring-brand/15",
  pending: "bg-accent-soft text-ink ring-accent/30",
  failed: "bg-ink/5 text-ink/65 ring-ink/10",
} as const;

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams?: Promise<{ page?: string }>;
}) {
  const params = (await searchParams) ?? {};
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const [, format, result] = await Promise.all([
    requireVerifiedUser(),
    getDisplayFormat(),
    listTransactions({ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }),
  ]);
  const transactions = result.ok ? result.data.map(mapTransaction) : [];
  const total = result.ok ? (result.pagination?.total ?? transactions.length) : 0;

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
                    {transaction.status}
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
                    {formatMinorCurrency(transaction.merchantAmountMinor ?? transaction.amountMinor, transaction.currency, format)}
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
                <th scope="col" className="px-4 py-3 font-semibold">Payment amount</th>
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
                    {formatMinorCurrency(transaction.merchantAmountMinor ?? transaction.amountMinor, transaction.currency, format)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-ink/55">
                    {formatDashboardDate(transaction.createdAt, format)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset ${statusStyles[transaction.status]}`}
                    >
                      {transaction.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </>
      )}

      {result.ok && transactions.length > 0 ? (
        <Notice tone="info" title="Verified records only">
          Only confirmed payments count as successful in SHONAX.
        </Notice>
      ) : null}

      <ListPager
        baseHref={ROUTES.dashboardTransactions}
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
        itemLabel="transactions"
      />
    </div>
  );
}
