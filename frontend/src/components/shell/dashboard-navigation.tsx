"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { logoutAction } from "@/app/actions/auth";
import { buttonClasses } from "@/components/ui/button";
import {
  ArrowUpRightIcon,
  LogOutIcon,
  MenuIcon,
  XIcon,
} from "@/components/ui/icons";
import { ROUTES } from "@/lib/routes";
import {
  DASHBOARD_NAV_GROUPS,
  MOBILE_MORE_NAV,
  MOBILE_PRIMARY_NAV,
  getActiveDashboardHref,
} from "./dashboard-nav";

function navLinkClasses(active: boolean) {
  return [
    "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
    active
      ? "bg-brand text-white shadow-[0_10px_24px_-16px_rgba(16,61,50,0.85)]"
      : "text-ink/70 hover:bg-ivory hover:text-brand",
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
                  aria-current={active ? "page" : undefined}
                  className={navLinkClasses(active)}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-accent" : "text-ink/55 group-hover:text-brand"
                    }`}
                  />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.status === "pending" ? (
                    <span
                      className={`text-[9px] font-semibold uppercase tracking-[0.1em] ${
                        active ? "text-white/60" : "text-ink/60"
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
  const activeHref = getActiveDashboardHref(pathname);
  const [open, setOpen] = useState(false);
  const moreButtonRef = useRef<HTMLButtonElement>(null);

  const activeIsInMore = MOBILE_MORE_NAV.some(
    (item) => item.href === activeHref,
  );

  function closeSheet() {
    setOpen(false);
    moreButtonRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        moreButtonRef.current?.focus();
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <>
      <nav
        aria-label="Customer workspace"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 shadow-[0_-12px_30px_-24px_rgba(16,61,50,0.6)] backdrop-blur-sm lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {MOBILE_PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeHref === item.href;

            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-w-0 flex-col items-center gap-1 px-1 pb-2.5 pt-2 text-[10px] font-medium ${
                  active ? "text-brand" : "text-ink/55"
                }`}
              >
                <span
                  className={`flex h-7 w-full max-w-12 items-center justify-center rounded-full ${
                    active ? "bg-brand-soft text-brand" : "text-ink/55"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="truncate">{item.shortLabel ?? item.label}</span>
              </Link>
            );
          })}

          <button
            ref={moreButtonRef}
            type="button"
            aria-expanded={open}
            aria-controls="customer-more-sheet"
            onClick={() => setOpen(true)}
            className={`flex min-w-0 flex-col items-center gap-1 px-1 pb-2.5 pt-2 text-[10px] font-medium ${
              activeIsInMore ? "text-brand" : "text-ink/55"
            }`}
          >
            <span
              className={`flex h-7 w-full max-w-12 items-center justify-center rounded-full ${
                activeIsInMore ? "bg-brand-soft text-brand" : "text-ink/55"
              }`}
            >
              <MenuIcon className="h-[18px] w-[18px]" />
            </span>
            <span>More</span>
          </button>
        </div>
      </nav>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={closeSheet}
            className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]"
          />

          <div
            id="customer-more-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-more-title"
            className="absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-3xl border-t border-line bg-white px-5 pt-3 shadow-[0_-30px_80px_-40px_rgba(16,61,50,0.65)]"
            style={{
              paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))",
            }}
          >
            <div className="mx-auto h-1.5 w-12 rounded-full bg-line" />

            <div className="mt-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/55">
                  Workspace
                </p>
                <h2
                  id="customer-more-title"
                  className="mt-1 text-lg font-semibold tracking-[-0.02em] text-brand"
                >
                  More sections
                </h2>
              </div>
              <button
                type="button"
                onClick={closeSheet}
                aria-label="Close navigation menu"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-ink/60 hover:text-brand"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex flex-col gap-1">
              {MOBILE_MORE_NAV.map((item) => {
                const Icon = item.icon;
                const active = activeHref === item.href;

                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={navLinkClasses(active)}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? "text-accent" : "text-ink/55"
                      }`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{item.label}</span>
                      <span
                        className={`mt-0.5 block text-[11px] font-normal ${
                          active ? "text-white/65" : "text-ink/60"
                        }`}
                      >
                        {item.description}
                      </span>
                    </span>
                    {item.status === "pending" ? (
                      <span
                        className={`text-[9px] font-semibold uppercase tracking-[0.1em] ${
                          active ? "text-white/60" : "text-ink/60"
                        }`}
                      >
                        Soon
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>

            <div className="mt-5 grid gap-2 border-t border-line pt-4">
              <Link
                href={ROUTES.home}
                onClick={() => setOpen(false)}
                className="inline-flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-ink/65 hover:bg-ivory hover:text-brand"
              >
                Back to website
                <ArrowUpRightIcon className="h-4 w-4" />
              </Link>

              <form action={logoutAction}>
                <button
                  type="submit"
                  className={buttonClasses("secondary", "md", "w-full")}
                >
                  <LogOutIcon className="h-4 w-4" />
                  Sign out
                </button>
              </form>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
