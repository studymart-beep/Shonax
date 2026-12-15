import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ROUTES } from "@/lib/routes";
import { logoutAction } from "@/app/actions/auth";
import { ShonaxLogo, PoweredByRoyce } from "@/components/brand/logo";
import { Badge } from "@/components/ui/feedback";
import { SkipLink } from "@/components/ui/skip-link";
import { ChevronDownIcon, BellIcon, LogOutIcon } from "@/components/ui/icons";
import { DesktopDashboardNav, MobileDashboardNav } from "./dashboard-navigation";

export type ShellUser = { name: string; email: string };

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function NotificationBell({
  unreadCount,
  tone,
}: {
  unreadCount: number;
  tone: "light" | "dark";
}) {
  const label =
    unreadCount > 0
      ? `Notifications, ${unreadCount} unread`
      : "Notifications, none unread";

  return (
    <Link
      href={ROUTES.dashboardNotifications}
      aria-label={label}
      className={[
        "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors",
        tone === "dark"
          ? "text-on-brand/80 hover:bg-on-brand/10 hover:text-on-brand"
          : "text-ink/65 hover:bg-ivory hover:text-brand-text",
      ].join(" ")}
    >
      <BellIcon className="h-[18px] w-[18px]" aria-hidden="true" />
      {unreadCount > 0 ? (
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[9px] font-bold leading-none text-on-brand ring-2 ring-brand-strong"
        >
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      ) : null}
    </Link>
  );
}

function LogoutButton() {
  return (
    <form action={logoutAction}>
      <button
        type="submit"
        className="inline-flex items-center gap-2 text-xs font-medium text-ink/55 transition-colors hover:text-brand-text"
      >
        <LogOutIcon className="h-3.5 w-3.5" />
        Sign out
      </button>
    </form>
  );
}

async function SidebarAccountCard({
  user,
}: {
  user: Promise<ShellUser>;
}) {
  const { name, email } = await user;

  return (
    <div className="rounded-2xl border border-line bg-ivory/70 p-3">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-on-brand">
          {initials(name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{name}</p>
          <p className="truncate text-[11px] text-ink/70">{email}</p>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
        <Badge tone="neutral">Email verified</Badge>
        <LogoutButton />
      </div>
    </div>
  );
}

function SidebarAccountFallback() {
  return (
    <div
      aria-hidden="true"
      className="rounded-2xl border border-line bg-ivory/70 p-3"
    >
      <div className="flex items-center gap-3">
        <span className="h-9 w-9 shrink-0 rounded-full bg-line/70" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="h-3.5 w-24 max-w-full rounded-full bg-line/80" />
          <div className="h-3 w-32 max-w-full rounded-full bg-line/60" />
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
        <div className="h-5 w-20 rounded-full bg-line/60" />
        <div className="h-3 w-12 rounded-full bg-line/60" />
      </div>
    </div>
  );
}

async function MobileAccountLink({
  user,
}: {
  user: Promise<ShellUser>;
}) {
  const { name } = await user;

  return (
    <Link
      href={ROUTES.dashboardSettings}
      className="flex min-w-0 items-center gap-2.5 rounded-full"
      aria-label={`Account settings for ${name}`}
    >
      <span className="hidden max-w-[9rem] truncate text-sm font-medium text-on-brand min-[400px]:block">
        {name}
      </span>
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-on-brand/10 text-[11px] font-semibold text-on-brand ring-1 ring-white/25"
      >
        {initials(name)}
      </span>
      <ChevronDownIcon
        aria-hidden="true"
        className="h-4 w-4 shrink-0 text-on-brand/70"
      />
    </Link>
  );
}

function MobileAccountFallback() {
  return (
    <Link
      href={ROUTES.dashboardSettings}
      aria-label="Account settings"
      className="flex min-w-0 items-center gap-2.5 rounded-full"
    >
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-on-brand/10 ring-1 ring-white/25"
      >
        <span className="h-3 w-5 rounded-full bg-on-brand/25" />
      </span>
      <ChevronDownIcon
        aria-hidden="true"
        className="h-4 w-4 shrink-0 text-on-brand/70"
      />
    </Link>
  );
}

export function UserShell({
  user,
  mobileNotification,
  desktopNotification,
  children,
}: {
  user: Promise<ShellUser>;
  /** Streamed by the layout so the shell never waits on notification counts. */
  mobileNotification: ReactNode;
  desktopNotification: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-viewport flex-1 flex-col bg-ivory">
      <SkipLink />

      <div className="flex flex-1">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-white lg:flex">
          <div className="flex h-16 shrink-0 items-center border-b border-line px-5">
            <Link
              href={ROUTES.dashboard}
              className="rounded-md"
              aria-label="SHONAX workspace"
            >
              <ShonaxLogo />
            </Link>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-5">
            <DesktopDashboardNav />

            <div className="mt-auto space-y-4 pt-8">
              <Suspense fallback={<SidebarAccountFallback />}>
                <SidebarAccountCard user={user} />
              </Suspense>

              <div className="flex items-center justify-between px-1">
                <Link
                  href={ROUTES.home}
                  className="text-xs font-medium text-ink/55 transition-colors hover:text-brand-text"
                >
                  Back to website
                </Link>
                <PoweredByRoyce />
              </div>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col pb-[var(--shonax-mobile-nav-height)] lg:pb-0">
          <header className="flex min-h-16 items-center justify-between gap-4 bg-brand-strong px-4 pt-[env(safe-area-inset-top)] sm:px-6 lg:hidden">
            <Link
              href={ROUTES.dashboard}
              className="rounded-md"
              aria-label="SHONAX workspace"
            >
              <ShonaxLogo tone="light" size="sm" />
            </Link>
            <div className="flex items-center gap-2">
              {mobileNotification}
              <Suspense fallback={<MobileAccountFallback />}>
                <MobileAccountLink user={user} />
              </Suspense>
            </div>
          </header>

          <header className="hidden h-16 items-center justify-between gap-4 border-b border-line bg-white px-8 lg:flex">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/70">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              Customer workspace
            </div>
            <div className="flex items-center gap-4">
              <span className="text-xs text-ink/70">
                Payments Made Simple.
              </span>
              {desktopNotification}
              <PoweredByRoyce />
            </div>
          </header>

          <main
            id="main"
            className="mx-auto w-full min-w-0 max-w-6xl flex-1 pb-8 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-6 sm:px-6 sm:pt-8 lg:px-10 lg:pb-12 lg:pt-10"
          >
            {children}
          </main>

          <footer className="bg-brand-strong py-2.5 text-center lg:hidden">
            <PoweredByRoyce tone="light" />
          </footer>

          <MobileDashboardNav />
        </div>
      </div>
    </div>
  );
}
