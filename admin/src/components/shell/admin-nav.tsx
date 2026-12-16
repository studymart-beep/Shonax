"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ROUTES } from "@/lib/routes";
import {
  ActivityIcon,
  BanknoteIcon,
  CreditCardIcon,
  DashboardIcon,
  LayersIcon,
  PercentIcon,
  SlidersIcon,
  UsersIcon,
} from "@/components/ui/icons";

const navItems = [
  { label: "Overview", href: ROUTES.admin, icon: DashboardIcon },
  { label: "Merchants", href: ROUTES.merchants, icon: UsersIcon },
  { label: "Payment Links", href: ROUTES.paymentLinks, icon: CreditCardIcon },
  { label: "Transactions", href: ROUTES.transactions, icon: LayersIcon },
  { label: "Revenue & Commission", href: ROUTES.revenue, icon: PercentIcon },
  { label: "Payouts", href: ROUTES.payouts, icon: BanknoteIcon },
  { label: "Activity Logs", href: ROUTES.activity, icon: ActivityIcon },
  { label: "Settings", href: ROUTES.settings, icon: SlidersIcon },
];

function useIsActive(href: string): boolean {
  const pathname = usePathname();
  return href === ROUTES.admin
    ? pathname === ROUTES.admin
    : pathname === href || pathname.startsWith(`${href}/`);
}

function NavItem({
  href,
  label,
  icon: Icon,
  horizontal,
}: {
  href: string;
  label: string;
  icon: typeof DashboardIcon;
  horizontal: boolean;
}) {
  const active = useIsActive(href);

  return (
    <Link
      href={href}
      prefetch
      aria-current={active ? "page" : undefined}
      className={
        horizontal
          ? `flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-xs font-medium transition-colors ${
              active
                ? "bg-white/10 font-semibold text-white"
                : "text-white/60 hover:bg-white/5 hover:text-white"
            }`
          : `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              active
                ? "bg-white/[0.08] font-semibold text-white"
                : "text-white/60 hover:bg-white/[0.04] hover:text-white"
            }`
      }
    >
      <Icon
        className={`h-4 w-4 ${active ? "text-accent" : "text-white/45"}`}
      />
      {label}
    </Link>
  );
}

export function AdminNavigation({
  orientation = "vertical",
}: {
  orientation?: "vertical" | "horizontal";
}) {
  const horizontal = orientation === "horizontal";

  return (
    <nav
      aria-label="Admin console"
      className={
        horizontal
          ? "flex gap-1 overflow-x-auto"
          : "flex flex-col gap-1"
      }
    >
      {navItems.map((item) => (
        <NavItem
          key={item.href}
          href={item.href}
          label={item.label}
          icon={item.icon}
          horizontal={horizontal}
        />
      ))}
    </nav>
  );
}
