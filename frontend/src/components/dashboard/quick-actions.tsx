import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import type { DashboardNavIcon } from "@/components/shell/dashboard-nav";
import {
  ArrowUpRightIcon,
  LinkIcon,
  PlusIcon,
  ReceiptIcon,
  UsersIcon,
} from "@/components/ui/icons";

const actions: {
  label: string;
  description: string;
  href: string;
  icon: DashboardNavIcon;
  pending: boolean;
}[] = [
  {
    label: "Create Payment Link",
    description: "Start a new collection",
    href: ROUTES.dashboardPaymentLinksNew,
    icon: PlusIcon,
    pending: true,
  },
  {
    label: "View Payment Links",
    description: "Manage shared links",
    href: ROUTES.dashboardPaymentLinks,
    icon: LinkIcon,
    pending: true,
  },
  {
    label: "View Transactions",
    description: "Review payment records",
    href: ROUTES.dashboardTransactions,
    icon: ReceiptIcon,
    pending: true,
  },
  {
    label: "View Customers",
    description: "See who has paid",
    href: ROUTES.dashboardCustomers,
    icon: UsersIcon,
    pending: true,
  },
];

export function QuickActions() {
  return (
    <section
      aria-labelledby="quick-actions-heading"
      className="rounded-2xl border border-line bg-white p-4 sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2
            id="quick-actions-heading"
            className="text-base font-semibold text-ink"
          >
            Quick actions
          </h2>
          <p className="mt-1 text-xs leading-5 text-ink/60">
            Shortcuts to your workspace tools. Payment features are clearly
            marked until integration is complete.
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {actions.map((action) => {
          const Icon = action.icon;

          return (
            <Link
              key={action.href}
              href={action.href}
              className="group flex min-h-[7.5rem] flex-col justify-between rounded-2xl border border-line bg-ivory/40 p-3.5 transition-colors hover:border-brand/25 hover:bg-white sm:p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-brand shadow-sm ring-1 ring-line">
                  <Icon className="h-4 w-4" />
                </span>
                <ArrowUpRightIcon className="h-3.5 w-3.5 shrink-0 text-ink/60 transition-colors group-hover:text-brand" />
              </div>

              <div className="mt-3">
                <p className="text-sm font-semibold leading-5 text-ink">
                  {action.label}
                </p>
                <p className="mt-0.5 text-[11px] leading-5 text-ink/55">
                  {action.description}
                </p>
                {action.pending ? (
                  <span className="mt-2 inline-flex rounded-full bg-accent-soft px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-ink/70 ring-1 ring-inset ring-accent/25">
                    Coming soon
                  </span>
                ) : null}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
