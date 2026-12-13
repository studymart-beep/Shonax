import Link from "next/link";
import type { ReactNode } from "react";
import { ROUTES } from "@/lib/routes";
import { PoweredByRoyce, ShonaxLogo } from "@/components/brand/logo";
import { LogoutButton } from "@/components/shell/logout-button";
import { Badge } from "@/components/ui/feedback";
import { SkipLink } from "@/components/ui/skip-link";
import {
  CreditCardIcon,
  DashboardIcon,
  KeyRoundIcon,
  SlidersIcon,
  UsersIcon,
} from "@/components/ui/icons";

const adminNav = [
  { label: "Overview", href: ROUTES.admin, icon: DashboardIcon, available: true },
  { label: "Users", icon: UsersIcon, available: false },
  { label: "Payments", icon: CreditCardIcon, available: false },
  { label: "Access", icon: KeyRoundIcon, available: false },
  { label: "Settings", icon: SlidersIcon, available: false },
];

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function AdminNavigation() {
  return (
    <nav aria-label="Admin console" className="flex flex-col gap-1">
      {adminNav.map((item) => {
        const Icon = item.icon;

        if (!item.available || !item.href) {
          return (
            <span
              key={item.label}
              aria-disabled="true"
              className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white/40"
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4" />
                {item.label}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/30">
                Soon
              </span>
            </span>
          );
        }

        return (
          <Link
            key={item.label}
            href={item.href}
            aria-current="page"
            className="flex items-center gap-3 rounded-xl bg-white/[0.08] px-3 py-2.5 text-sm font-semibold text-white"
          >
            <Icon className="h-4 w-4 text-accent" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function AdminMobileNavigation() {
  return (
    <nav
      aria-label="Admin console"
      className="flex gap-1 overflow-x-auto border-b border-white/10 bg-night px-3 py-2 lg:hidden"
    >
      {adminNav.map((item) => {
        const Icon = item.icon;

        if (!item.available || !item.href) {
          return (
            <span
              key={item.label}
              aria-disabled="true"
              className="flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-xs font-medium text-white/40"
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </span>
          );
        }

        return (
          <Link
            key={item.label}
            href={item.href}
            aria-current="page"
            className="flex shrink-0 items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold text-white"
          >
            <Icon className="h-4 w-4 text-accent" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminShell({
  user,
  children,
}: {
  user: { name: string; email: string };
  children: ReactNode;
}) {
  const frontendUrl =
    process.env.NEXT_PUBLIC_FRONTEND_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    "/";

  return (
    <div
      data-surface="dark"
      className="flex min-h-full flex-1 flex-col bg-night text-white"
    >
      <SkipLink />

      <div className="flex flex-1">
        <aside className="hidden w-64 shrink-0 flex-col border-r border-white/10 bg-night-panel lg:flex">
          <div className="flex h-16 items-center justify-between gap-3 border-b border-white/10 px-5">
            <Link
              href={ROUTES.admin}
              className="rounded-md"
              aria-label="SHONAX admin console"
            >
              <ShonaxLogo tone="light" />
            </Link>
            <Badge tone="dark">Admin</Badge>
          </div>

          <div className="flex flex-1 flex-col px-3 py-6">
            <div className="mb-3 flex items-center justify-between px-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/50">
                Console
              </p>
            </div>

            <AdminNavigation />

            <div className="mt-auto space-y-4 pt-8">
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-xs font-semibold text-accent">
                    {initials(user.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {user.name}
                    </p>
                    <p className="truncate text-[11px] text-white/65">
                      {user.email}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/50">
                    Role
                  </span>
                  <Badge tone="dark">Admin</Badge>
                </div>
                <LogoutButton className="mt-3 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-medium text-white/75 transition-colors hover:bg-white/[0.07] hover:text-white disabled:opacity-50" />
              </div>

              <div className="flex items-center justify-between px-1">
                <Link
                  href={frontendUrl}
                  className="text-xs font-medium text-white/65 hover:text-white"
                >
                  Back to website
                </Link>
                <PoweredByRoyce tone="light" />
              </div>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-16 items-center justify-between gap-4 border-b border-white/10 bg-night px-4 lg:hidden">
            <Link
              href={ROUTES.admin}
              className="rounded-md"
              aria-label="SHONAX admin console"
            >
              <ShonaxLogo tone="light" />
            </Link>
            <div className="flex items-center gap-2">
              <Badge tone="dark">Admin</Badge>
              <LogoutButton className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs font-medium text-white/75 transition-colors hover:bg-white/[0.07] hover:text-white disabled:opacity-50" />
            </div>
          </header>

          <AdminMobileNavigation />

          <header className="hidden h-16 items-center justify-between gap-4 border-b border-white/10 bg-night px-8 lg:flex">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/65">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              Admin console
            </div>
            <div className="flex items-center gap-4">
              <span className="text-xs text-white/55">
                Restricted operations
              </span>
              <PoweredByRoyce tone="light" />
            </div>
          </header>

          <main
            id="main"
            className="flex-1 px-5 py-8 sm:px-8 lg:px-10 lg:py-10"
          >
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
