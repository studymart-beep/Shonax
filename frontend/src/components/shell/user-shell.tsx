import Link from "next/link";
import type { ReactNode } from "react";
import { ROUTES } from "@/lib/routes";
import { logoutAction } from "@/app/actions/auth";
import { ShonaxLogo, PoweredByRoyce } from "@/components/brand/logo";
import { Badge } from "@/components/ui/feedback";
import { SkipLink } from "@/components/ui/skip-link";
import {
  CreditCardIcon,
  DashboardIcon,
  LogOutIcon,
  SlidersIcon,
  UsersIcon,
} from "@/components/ui/icons";

const primaryNav = [
  { label: "Overview", href: ROUTES.dashboard, icon: DashboardIcon, available: true },
  { label: "Payments", icon: CreditCardIcon, available: false },
  { label: "Customers", icon: UsersIcon, available: false },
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

function UserNavigation() {
  return (
    <nav aria-label="User workspace" className="flex flex-col gap-1">
      {primaryNav.map((item) => {
        const Icon = item.icon;

        if (!item.available || !item.href) {
          return (
            <span
              key={item.label}
              aria-disabled="true"
              className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink/40"
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4" />
                {item.label}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ink/35">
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
            className="flex items-center gap-3 rounded-xl bg-brand px-3 py-2.5 text-sm font-semibold text-white"
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function MobileNavigation() {
  return (
    <nav
      aria-label="User workspace"
      className="flex gap-1 overflow-x-auto border-b border-line bg-white px-3 py-2 lg:hidden"
    >
      {primaryNav.map((item) => {
        const Icon = item.icon;

        if (!item.available || !item.href) {
          return (
            <span
              key={item.label}
              aria-disabled="true"
              className="flex shrink-0 items-center gap-2 rounded-full px-3 py-2 text-xs font-medium text-ink/40"
            >
              <Icon className="h-4 w-4" />
              {item.label}
              <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-ink/35">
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
            className="flex shrink-0 items-center gap-2 rounded-full bg-brand px-3 py-2 text-xs font-semibold text-white"
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function LogoutButton({ compact = false }: { compact?: boolean }) {
  return (
    <form action={logoutAction}>
      <button
        type="submit"
        className={
          compact
            ? "inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-medium text-ink/65 hover:text-brand"
            : "inline-flex items-center gap-2 text-xs font-medium text-ink/55 hover:text-brand"
        }
      >
        <LogOutIcon className="h-3.5 w-3.5" />
        Sign out
      </button>
    </form>
  );
}

export function UserShell({
  user,
  children,
}: {
  user: { name: string; email: string };
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-ivory">
      <SkipLink />

      <div className="flex flex-1">
        <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-white lg:flex">
          <div className="flex h-16 items-center border-b border-line px-5">
            <Link
              href={ROUTES.dashboard}
              className="rounded-md"
              aria-label="SHONAX workspace"
            >
              <ShonaxLogo />
            </Link>
          </div>

          <div className="flex flex-1 flex-col px-3 py-6">
            <div className="mb-3 flex items-center justify-between px-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/65">
                Workspace
              </p>
            </div>

            <UserNavigation />

            <div className="mt-auto space-y-4 pt-8">
              <div className="rounded-2xl border border-line bg-ivory/70 p-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white">
                    {initials(user.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">
                      {user.name}
                    </p>
                    <p className="truncate text-[11px] text-ink/70">
                      {user.email}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                  <Badge tone="neutral">Verified user</Badge>
                  <LogoutButton />
                </div>
              </div>

              <div className="flex items-center justify-between px-1">
                <Link
                  href={ROUTES.home}
                  className="text-xs font-medium text-ink/40 hover:text-brand"
                >
                  Back to website
                </Link>
                <PoweredByRoyce />
              </div>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-16 items-center justify-between gap-4 border-b border-line bg-white px-4 lg:hidden">
            <Link
              href={ROUTES.dashboard}
              className="rounded-md"
              aria-label="SHONAX workspace"
            >
              <ShonaxLogo />
            </Link>
            <div className="flex items-center gap-2">
              <Badge tone="neutral">Verified</Badge>
              <LogoutButton compact />
            </div>
          </header>

          <MobileNavigation />

          <header className="hidden h-16 items-center justify-between gap-4 border-b border-line bg-white px-8 lg:flex">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/70">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              User workspace
            </div>
            <div className="flex items-center gap-4">
              <span className="text-xs text-ink/70">
                Payments Made Simple.
              </span>
              <PoweredByRoyce />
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
