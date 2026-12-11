import type { Metadata } from "next";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { Badge, Notice } from "@/components/ui/feedback";
import { UsersIcon } from "@/components/ui/icons";
import { listCustomers } from "@/lib/api/resources";
import { formatDashboardDate, formatMinorCurrency } from "@/lib/dashboard/format";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Customers",
  description: "See the customers who have paid you through SHONAX.",
  robots: { index: false, follow: false },
};

export default async function CustomersPage() {
  await requireVerifiedUser();
  const result = await listCustomers({ limit: 100 });
  const customers = result.ok ? result.data : [];

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Customers"
        description="See the people and businesses behind your verified payments."
        breadcrumbs={[{ label: "Customers" }]}
        badge={
          result.ok ? (
            <Badge tone="neutral">{customers.length} customers</Badge>
          ) : (
            <Badge tone="accent">Unavailable</Badge>
          )
        }
      />

      {!result.ok ? (
        <Notice tone="warning" title="Customers are unavailable">
          {result.reason === "not_configured"
            ? "The shared payment API is not configured for this deployment yet."
            : result.message}{" "}
          No demo customers are shown.
        </Notice>
      ) : customers.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-white px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
            <UsersIcon className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-ink">
            No customers yet
          </h2>
          <p className="mt-2 max-w-md text-sm leading-7 text-ink/60">
            Customer records appear after a guest completes a verified payment
            through one of your links. No invented contacts are displayed.
          </p>
        </section>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-ivory/40 text-[10px] uppercase tracking-[0.12em] text-ink/55">
                <th scope="col" className="px-4 py-3 font-semibold">Customer</th>
                <th scope="col" className="px-4 py-3 font-semibold">Email</th>
                <th scope="col" className="px-4 py-3 font-semibold">Phone</th>
                <th scope="col" className="px-4 py-3 font-semibold">Payments</th>
                <th scope="col" className="px-4 py-3 font-semibold">Total paid</th>
                <th scope="col" className="px-4 py-3 font-semibold">Since</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {customers.map((customer) => (
                <tr key={customer.id}>
                  <td className="px-4 py-3 font-medium text-ink">{customer.name}</td>
                  <td className="max-w-[14rem] truncate px-4 py-3 text-xs text-ink/60">
                    {customer.email ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink/60">
                    {customer.phone ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink/60">
                    {customer.paymentCount}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold text-brand">
                    {formatMinorCurrency(customer.totalPaidMinor, customer.currency)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-ink/55">
                    {formatDashboardDate(customer.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
