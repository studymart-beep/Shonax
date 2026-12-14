"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  DASHBOARD_NAV_GROUPS,
  DASHBOARD_NAV_ITEMS,
  MOBILE_MORE_TAB_IDS,
  MOBILE_PRIMARY_NAV,
  getActiveDashboardHref,
} from "./dashboard-nav";

const subscribeToNothing = () => () => {};
const isMountedOnClient = () => true;
const wasMountedOnServer = () => false;

function navLinkClasses(active: boolean) {
  return [
    "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
    active
      ? "bg-brand text-on-brand shadow-[0_10px_24px_-16px_rgba(16,61,50,0.85)]"
      : "text-ink/70 hover:bg-ivory hover:text-brand-text",
  ].join(" ");
}

export function DesktopDashboardNav() {
  const pathname = usePathname();
  const activeHref = getActiveDashboardHref(pathname);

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

export function MobileDashboardNav() {
  const pathname = usePathname();
  // Portal only after hydration: the server has no document.
  const mounted = useSyncExternalStore(
    subscribeToNothing,
    isMountedOnClient,
    wasMountedOnServer,
  );
  const activeHref = getActiveDashboardHref(pathname);
  const activeId = DASHBOARD_NAV_ITEMS.find((item) => item.href === activeHref)?.id;

  if (!mounted) return null;

  return createPortal(
    <nav
      aria-label="Customer workspace"
      className="fixed inset-x-0 bottom-0 z-50 h-[var(--shonax-mobile-nav-height)] transform-gpu border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-12px_30px_-24px_rgba(16,61,50,0.6)] lg:hidden"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-4">
        {MOBILE_PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active =
            activeHref === item.href ||
            (item.id === "more" && activeId !== undefined && MOBILE_MORE_TAB_IDS.includes(activeId));

          return (
            <Link
              key={item.id}
              href={item.href}
              prefetch
              aria-current={active ? "page" : undefined}
              className={`relative flex min-w-0 flex-col items-center gap-1 px-1 pb-2.5 pt-2 text-[11px] font-medium ${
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
    </nav>,
    document.body,
  );
}
