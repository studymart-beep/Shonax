import type { Metadata } from "next";
import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { buttonClasses } from "@/components/ui/button";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BarChartIcon,
  ChevronRightIcon,
  LifeBuoyIcon,
  LogOutIcon,
  ReceiptIcon,
  SlidersIcon,
  TrendingUpIcon,
  UsersIcon,
  WalletIcon,
} from "@/components/ui/icons";
import type { DashboardNavIcon } from "@/components/shell/dashboard-nav";
import { ROUTES } from "@/lib/routes";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "More",
  description: "Explore more SHONAX features and manage your account.",
  robots: { index: false, follow: false },
};

const items: {
  label: string;
  description: string;
  href: string;
  icon: DashboardNavIcon;
}[] = [
  {
    label: "Transaction History",
    description: "View all your transactions",
    href: ROUTES.dashboardTransactions,
    icon: ReceiptIcon,
  },
  {
    label: "Customers",
    description: "Manage your customers",
    href: ROUTES.dashboardCustomers,
    icon: UsersIcon,
  },
  {
    label: "Payouts",
    description: "Track settlements from collected payments",
    href: ROUTES.dashboardPayouts,
    icon: WalletIcon,
  },
  {
    label: "Analytics",
    description: "Track performance & insights",
    href: ROUTES.dashboardReports,
    icon: BarChartIcon,
  },
  {
    label: "Settings",
    description: "Update your profile and preferences",
    href: ROUTES.dashboardSettings,
    icon: SlidersIcon,
  },
  {
    label: "Help & Support",
    description: "Get help or contact support",
    href: ROUTES.dashboardHelp,
    icon: LifeBuoyIcon,
  },
];

export default async function MorePage() {
  await requireVerifiedUser();

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <div>
        <div className="flex items-center gap-3">
          <Link
            href={ROUTES.dashboard}
            aria-label="Back to dashboard"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink transition-colors hover:text-brand-text"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-ink">More</h1>
        </div>
        <p className="mt-2 text-sm text-ink/60">
          Explore more features and manage your account.
        </p>
      </div>

      <nav aria-label="More sections">
        <ul className="space-y-3">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="group flex items-center gap-4 rounded-2xl border border-line bg-white px-4 py-4 shadow-[0_18px_40px_-38px_rgba(16,61,50,0.45)] transition-colors hover:border-brand/25 sm:px-5"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-text">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-semibold text-ink group-hover:text-brand-text">
                      {item.label}
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-ink/55">
                      {item.description}
                    </span>
                  </span>
                  <ChevronRightIcon className="h-5 w-5 shrink-0 text-ink/40 transition-colors group-hover:text-brand-text" />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <section className="relative overflow-hidden rounded-2xl bg-[#DFF3E4] fixed-light p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface/70 text-accent-strong">
            <TrendingUpIcon className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold leading-snug text-ink">
              Grow Your Business with SHONAX
            </h2>
            <p className="mt-1 max-w-sm text-sm leading-6 text-ink/65">
              Accept payments, share links and get more customers.
            </p>
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <Link
            href={ROUTES.dashboardPaymentLinksNew}
            className={buttonClasses("accent", "md")}
          >
            Create a payment link
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <form action={logoutAction} className="pt-1">
        <button
          type="submit"
          className={buttonClasses("secondary", "md", "w-full sm:w-auto")}
        >
          <LogOutIcon className="h-4 w-4" />
          Sign out
        </button>
      </form>
    </div>
  );
}
