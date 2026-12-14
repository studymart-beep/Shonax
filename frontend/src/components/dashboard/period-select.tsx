"use client";

import { usePathname, useRouter } from "next/navigation";
import { ChevronDownIcon } from "@/components/ui/icons";
import {
  SALES_PERIODS,
  type SalesPeriod,
} from "@/lib/dashboard/metrics";

/**
 * URL-driven period selector for the Sales Overview chart. Changing it
 * updates `?period=` so the server component re-slices the real revenue
 * series; the welcome pill and the chart pill stay in sync via the URL.
 */
export function PeriodSelect({
  value,
  id = "sales-period",
}: {
  value: SalesPeriod;
  id?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();

  return (
    <div className="relative inline-flex max-w-full shrink-0 items-center">
      <label htmlFor={id} className="sr-only">
        Sales overview period
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          router.replace(next === "30d" ? pathname : `${pathname}?period=${next}`, {
            scroll: false,
          });
        }}
        className="h-9 cursor-pointer appearance-none rounded-full border border-line bg-white py-0 pl-3.5 pr-8 text-xs font-medium text-ink shadow-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
      >
        {SALES_PERIODS.map((period) => (
          <option key={period.id} value={period.id}>
            {period.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink/50"
      />
    </div>
  );
}
