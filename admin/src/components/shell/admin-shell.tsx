import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ROUTES } from "@/lib/routes";
import {
  AdminNotificationBell,
  AdminNotificationBellFallback,
} from "@/components/shell/admin-notification-bell";
import { PoweredByRoyce, ShonaxLogo } from "@/components/brand/logo";
import { LogoutButton } from "@/components/shell/logout-button";
import { AdminNavigation } from "@/components/shell/admin-nav";
import { Badge } from "@/components/ui/feedback";
import { SkipLink } from "@/components/ui/skip-link";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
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

          <div className="flex flex-1 flex-col overflow-y-auto px-3 py-6">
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
              <Suspense fallback={<AdminNotificationBellFallback />}>
                <AdminNotificationBell />
              </Suspense>
              <Badge tone="dark">Admin</Badge>
              <LogoutButton className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs font-medium text-white/75 transition-colors hover:bg-white/[0.07] hover:text-white disabled:opacity-50" />
            </div>
          </header>

          <div className="border-b border-white/10 bg-night px-3 py-2 lg:hidden">
            <AdminNavigation orientation="horizontal" />
          </div>

          <header className="hidden h-16 items-center justify-between gap-4 border-b border-white/10 bg-night px-8 lg:flex">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/65">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              Admin console
            </div>
            <div className="flex items-center gap-4">
              <span className="text-xs text-white/55">
                Restricted operations
              </span>
              <Suspense fallback={<AdminNotificationBellFallback />}>
                <AdminNotificationBell />
              </Suspense>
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
