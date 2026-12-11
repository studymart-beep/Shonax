import type { ComponentType, SVGProps } from "react";
import {
  BarChartIcon,
  DashboardIcon,
  LifeBuoyIcon,
  LinkIcon,
  PlusIcon,
  ReceiptIcon,
  SlidersIcon,
  UsersIcon,
  WalletIcon,
} from "@/components/ui/icons";
import { ROUTES } from "@/lib/routes";

export type DashboardNavIcon = ComponentType<SVGProps<SVGSVGElement>>;

export type DashboardNavItem = {
  id: string;
  label: string;
  /** Compact label for the mobile bottom bar. */
  shortLabel?: string;
  href: string;
  icon: DashboardNavIcon;
  description: string;
  /** `pending` means the destination is honest about awaiting payment integration. */
  status: "available" | "pending";
};

const workspaceItems: DashboardNavItem[] = [
  {
    id: "overview",
    label: "Overview",
    shortLabel: "Overview",
    href: ROUTES.dashboard,
    icon: DashboardIcon,
    description: "Workspace summary and account status",
    status: "available",
  },
  {
    id: "create-payment-link",
    label: "Create Payment Link",
    href: ROUTES.dashboardPaymentLinksNew,
    icon: PlusIcon,
    description: "Create a new collection link",
    status: "pending",
  },
  {
    id: "payment-links",
    label: "Payment Links",
    shortLabel: "Links",
    href: ROUTES.dashboardPaymentLinks,
    icon: LinkIcon,
    description: "Manage your collection links",
    status: "pending",
  },
  {
    id: "transactions",
    label: "Transactions",
    shortLabel: "Transactions",
    href: ROUTES.dashboardTransactions,
    icon: ReceiptIcon,
    description: "Review payment records",
    status: "pending",
  },
  {
    id: "customers",
    label: "Customers",
    shortLabel: "Customers",
    href: ROUTES.dashboardCustomers,
    icon: UsersIcon,
    description: "People who have paid you",
    status: "pending",
  },
  {
    id: "payouts",
    label: "Payouts",
    href: ROUTES.dashboardPayouts,
    icon: WalletIcon,
    description: "Settlement and payout history",
    status: "pending",
  },
  {
    id: "reports",
    label: "Reports & Exports",
    href: ROUTES.dashboardReports,
    icon: BarChartIcon,
    description: "Download financial reports",
    status: "pending",
  },
];

const accountItems: DashboardNavItem[] = [
  {
    id: "settings",
    label: "Settings",
    href: ROUTES.dashboardSettings,
    icon: SlidersIcon,
    description: "Profile, security and session",
    status: "available",
  },
  {
    id: "help",
    label: "Help & Support",
    href: ROUTES.dashboardHelp,
    icon: LifeBuoyIcon,
    description: "Guidance and account help",
    status: "available",
  },
];

export const DASHBOARD_NAV_GROUPS: {
  label: string;
  items: DashboardNavItem[];
}[] = [
  { label: "Workspace", items: workspaceItems },
  { label: "Account", items: accountItems },
];

export const DASHBOARD_NAV_ITEMS: DashboardNavItem[] =
  DASHBOARD_NAV_GROUPS.flatMap((group) => group.items);

export const MOBILE_PRIMARY_NAV: DashboardNavItem[] = DASHBOARD_NAV_ITEMS.filter(
  (item) =>
    item.id === "overview" ||
    item.id === "payment-links" ||
    item.id === "transactions" ||
    item.id === "customers",
);

export const MOBILE_MORE_NAV: DashboardNavItem[] = DASHBOARD_NAV_ITEMS.filter(
  (item) => !MOBILE_PRIMARY_NAV.some((primary) => primary.id === item.id),
);

/**
 * Pick the most specific nav destination for the current pathname so
 * `/dashboard/payment-links/new` highlights "Create Payment Link" rather than
 * its parent section.
 */
export function getActiveDashboardHref(pathname: string): string | null {
  const matches = DASHBOARD_NAV_ITEMS.filter(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );

  if (matches.length === 0) return null;

  return matches.reduce((best, item) =>
    item.href.length > best.href.length ? item : best,
  ).href;
}

export function isDashboardNavActive(
  pathname: string,
  href: string,
): boolean {
  return getActiveDashboardHref(pathname) === href;
}
