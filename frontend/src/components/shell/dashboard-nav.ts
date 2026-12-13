import type { ComponentType, SVGProps } from "react";
import {
  BarChartIcon,
  BellIcon,
  CreditCardIcon,
  DotsIcon,
  HomeIcon,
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
  /** `pending` is reserved for destinations that are not ready yet. */
  status: "available" | "pending";
};

const workspaceItems: DashboardNavItem[] = [
  {
    id: "overview",
    label: "Dashboard",
    shortLabel: "Dashboard",
    href: ROUTES.dashboard,
    icon: HomeIcon,
    description: "Workspace summary and account status",
    status: "available",
  },
  {
    id: "create-payment-link",
    label: "Create Payment Link",
    href: ROUTES.dashboardPaymentLinksNew,
    icon: PlusIcon,
    description: "Create a new collection link",
    status: "available",
  },
  {
    id: "payment-links",
    label: "Payment Links",
    shortLabel: "Links",
    href: ROUTES.dashboardPaymentLinks,
    icon: LinkIcon,
    description: "Manage your collection links",
    status: "available",
  },
  {
    id: "payments",
    label: "Payments",
    shortLabel: "Payments",
    href: ROUTES.dashboardPayments,
    icon: CreditCardIcon,
    description: "Collect payments and track activity",
    status: "available",
  },
  {
    id: "transactions",
    label: "Transactions",
    shortLabel: "Transactions",
    href: ROUTES.dashboardTransactions,
    icon: ReceiptIcon,
    description: "Review payment records",
    status: "available",
  },
  {
    id: "customers",
    label: "Customers",
    shortLabel: "Customers",
    href: ROUTES.dashboardCustomers,
    icon: UsersIcon,
    description: "People who have paid you",
    status: "available",
  },
  {
    id: "payouts",
    label: "Payouts",
    href: ROUTES.dashboardPayouts,
    icon: WalletIcon,
    description: "Settlement and payout history",
    status: "available",
  },
  {
    id: "reports",
    label: "Reports & Exports",
    href: ROUTES.dashboardReports,
    icon: BarChartIcon,
    description: "Download financial reports",
    status: "available",
  },
];

const accountItems: DashboardNavItem[] = [
  {
    id: "notifications",
    label: "Notifications",
    href: ROUTES.dashboardNotifications,
    icon: BellIcon,
    description: "Payment, payout and security activity",
    status: "available",
  },
  {
    id: "more",
    label: "More",
    href: ROUTES.dashboardMore,
    icon: DotsIcon,
    description: "Transaction history, customers, analytics and settings",
    status: "available",
  },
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

/**
 * Approved mobile bottom navigation: Dashboard | Links | Payments | More.
 * "More" is a real page (`/dashboard/more`) that links to transaction
 * history, customers, analytics, settings and help.
 */
export const MOBILE_PRIMARY_NAV: DashboardNavItem[] = [
  "overview",
  "payment-links",
  "payments",
  "more",
]
  .map((id) => DASHBOARD_NAV_ITEMS.find((item) => item.id === id))
  .filter((item): item is DashboardNavItem => Boolean(item));

/** Destinations reached from the More page; these highlight the More tab. */
export const MOBILE_MORE_TAB_IDS: string[] = [
  "more",
  "notifications",
  "transactions",
  "customers",
  "payouts",
  "reports",
  "settings",
  "help",
];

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
