"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  DASHBOARD_NAV_GROUPS,
  DASHBOARD_NAV_ITEMS,
  MOBILE_MORE_TAB_IDS,
  MOBILE_PRIMARY_NAV,
  getActiveDashboardHref,
  type DashboardNavItem,
} from "./dashboard-nav";

const subscribeToNothing = () => () => {};
const isMountedOnClient = () => true;
const wasMountedOnServer = () => false;

function navLinkClasses(active: boolean) {
  return [
    "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-[background-color,color,opacity] active:opacity-70",
    active
      ? "bg-brand text-on-brand shadow-[0_10px_24px_-16px_rgba(16,61,50,0.85)]"
      : "text-ink/70 hover:bg-ivory hover:text-brand-text",
  ].join(" ");
}

function DesktopNavLinks({ activeHref }: { activeHref: string | null }) {
  return (
    <nav aria-label="Customer workspace" className="flex flex-col gap-6">
      {DASHBOARD_NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/55">
            {group.label}
          </p>
          <div className="flex flex-col gap-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = activeHref === item.href;

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  prefetch
                  aria-current={active ? "page" : undefined}
                  className={navLinkClasses(active)}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-accent" : "text-ink/55 group-hover:text-brand-text"
                    }`}
                  />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.status === "pending" ? (
                    <span
                      className={`text-[9px] font-semibold uppercase tracking-[0.1em] ${
                        active ? "text-on-brand/60" : "text-ink/60"
                      }`}
                    >
                      Soon
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function DesktopNavWithPathname() {
  const pathname = usePathname();
  return <DesktopNavLinks activeHref={getActiveDashboardHref(pathname)} />;
}

export function DesktopDashboardNav() {
  // `usePathname` is request data: it is resolved from the current URL during a
  // real request, but suspends while a route is prerendered. Keeping it in a
  // Suspense boundary lets the workspace shell render immediately and fills in
  // the active item as soon as the path is known.
  return (
    <Suspense fallback={<DesktopNavLinks activeHref={null} />}>
      <DesktopNavWithPathname />
    </Suspense>
  );
}

function MobileNavLinks({
  activeHref,
  activeId,
}: {
  activeHref: string | null;
  activeId: string | undefined;
}) {
  return (
    <div className="mx-auto grid h-16 max-w-lg grid-cols-4">
      {MOBILE_PRIMARY_NAV.map((item) => {
        const Icon = item.icon;
        const active =
          activeHref === item.href ||
          (item.id === "more" &&
            activeId !== undefined &&
            MOBILE_MORE_TAB_IDS.includes(activeId));

        return (
          <Link
            key={item.id}
            href={item.href}
            prefetch
            aria-current={active ? "page" : undefined}
            className={`relative flex min-w-0 flex-col items-center gap-1 px-1 pb-2.5 pt-2 text-[11px] font-medium transition-opacity active:opacity-70 ${
              active ? "text-accent" : "text-ink/60"
            }`}
          >
            <Icon className="h-[22px] w-[22px]" />
            <span className="truncate">{item.shortLabel ?? item.label}</span>
            <span
              aria-hidden="true"
              className={`absolute inset-x-4 bottom-0 h-[3px] rounded-t-full ${
                active ? "bg-accent" : "bg-transparent"
              }`}
            />
          </Link>
        );
      })}
    </div>
  );
}

function MobileNavWithPathname() {
  const pathname = usePathname();
  const activeHref = getActiveDashboardHref(pathname);
  const activeId = DASHBOARD_NAV_ITEMS.find(
    (item: DashboardNavItem) => item.href === activeHref,
  )?.id;

  return <MobileNavLinks activeHref={activeHref} activeId={activeId} />;
}

export function MobileDashboardNav() {
  // Portal only after hydration: the server has no document.
  const mounted = useSyncExternalStore(
    subscribeToNothing,
    isMountedOnClient,
    wasMountedOnServer,
  );

  if (!mounted) return null;

  return createPortal(
    <nav
      aria-label="Customer workspace"
      className="fixed inset-x-0 bottom-0 z-50 h-[var(--shonax-mobile-nav-height)] border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-12px_30px_-24px_rgba(16,61,50,0.6)] lg:hidden"
    >
      <Suspense fallback={<MobileNavLinks activeHref={null} activeId={undefined} />}>
        <MobileNavWithPathname />
      </Suspense>
    </nav>,
    document.body,
  );
}
