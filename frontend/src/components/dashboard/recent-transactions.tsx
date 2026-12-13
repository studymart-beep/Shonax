import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { ReceiptIcon, ArrowRightIcon } from "@/components/ui/icons";
import {
  formatDashboardDate,
  formatMinorCurrency,
  type DisplayFormatOptions,
} from "@/lib/dashboard/format";
import {
  paymentStatusLabel,
  type PaymentStatus,
  type RecentTransaction,
} from "@/lib/dashboard/payments";

const statusStyles: Record<PaymentStatus, string> = {
  successful: "bg-brand/[0.07] text-brand-text ring-brand/15",
  pending: "bg-accent-soft text-ink ring-accent/30",
  failed: "bg-ink/5 text-ink/65 ring-ink/10",
  refunded: "bg-ink/5 text-ink/65 ring-ink/10",
  partially_refunded: "bg-ink/5 text-ink/65 ring-ink/10",
  disputed: "bg-accent-soft text-ink ring-accent/30",
  cancelled: "bg-ink/5 text-ink/65 ring-ink/10",
};

function StatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset ${statusStyles[status]}`}
    >
      {paymentStatusLabel(status)}
    </span>
  );
}

export function RecentTransactions({
  transactions,
  available,
  reason,
  format,
}: {
  transactions: RecentTransaction[];
  available: boolean;
  reason?: string;
  format?: DisplayFormatOptions;
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-4 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">
            Recent payment activity
          </h2>
          <p className="mt-1 text-xs leading-5 text-ink/60">
            Latest payment records from your account.
          </p>
        </div>
        <Link
          href={ROUTES.dashboardTransactions}
          className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-brand-text transition-colors hover:text-brand-text-strong"
        >
          View all
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>

      {!available || transactions.length === 0 ? (
        <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-ivory/50 px-5 py-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-brand-text shadow-sm ring-1 ring-line">
            <ReceiptIcon className="h-5 w-5" />
          </span>
          <p className="mt-4 text-sm font-semibold text-ink">
            {available
              ? "No transactions yet"
              : "Transactions are not connected yet"}
          </p>
          <p className="mt-2 max-w-md text-xs leading-6 text-ink/60">
            {available
              ? "Your first verified payment will appear here. No sample records are shown."
              : reason ??
                "Payment records will appear here once your first payment is confirmed."}
          </p>
        </div>
      ) : (
        <>
          <ul className="mt-5 space-y-2.5 md:hidden">
            {transactions.map((transaction) => (
              <li
                key={transaction.id}
                className="rounded-xl border border-line bg-ivory/40 p-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#DCE9F7] fixed-light text-[11px] font-bold text-[#2B5C8A]"
                    >
                      {(transaction.customerName.trim()[0] ?? "?").toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/55">
                        {transaction.reference}
                      </p>
                      <p className="mt-0.5 truncate text-sm font-semibold text-ink">
                        {transaction.customerName}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={transaction.status} />
                </div>
                <p className="mt-1 line-clamp-2 text-xs leading-5 text-ink/60">
                  {transaction.description}
                </p>
                <div className="mt-3 flex items-end justify-between gap-3">
                  <p className="text-sm font-semibold text-brand-text">
                    {formatMinorCurrency(
                      transaction.amountMinor,
                      transaction.currency,
                      format,
                    )}
                  </p>
                  <p className="text-[11px] text-ink/60">
                    {formatDashboardDate(transaction.createdAt, format)}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-5 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-[10px] uppercase tracking-[0.12em] text-ink/55">
                  <th scope="col" className="pb-2.5 pr-4 font-semibold">
                    Reference
                  </th>
                  <th scope="col" className="pb-2.5 pr-4 font-semibold">
                    Customer
                  </th>
                  <th scope="col" className="pb-2.5 pr-4 font-semibold">
                    Description
                  </th>
                  <th scope="col" className="pb-2.5 pr-4 font-semibold">
                    Amount
                  </th>
                  <th scope="col" className="pb-2.5 pr-4 font-semibold">
                    Date
                  </th>
                  <th scope="col" className="pb-2.5 text-right font-semibold">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {transactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td className="whitespace-nowrap py-3 pr-4 text-xs font-medium text-ink/60">
                      {transaction.reference}
                    </td>
                    <td className="max-w-[12rem] truncate py-3 pr-4 font-medium text-ink">
                      {transaction.customerName}
                    </td>
                    <td className="max-w-[16rem] truncate py-3 pr-4 text-xs text-ink/60">
                      {transaction.description}
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4 font-semibold text-brand-text">
                      {formatMinorCurrency(
                        transaction.amountMinor,
                        transaction.currency,
                        format,
                      )}
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4 text-xs text-ink/55">
                      {formatDashboardDate(transaction.createdAt, format)}
                    </td>
                    <td className="py-3 text-right">
                      <StatusBadge status={transaction.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
