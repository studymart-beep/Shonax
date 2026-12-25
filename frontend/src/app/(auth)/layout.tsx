import Link from "next/link";
import type { Metadata } from "next";
import { ROUTES } from "@/lib/routes";
import { ShonaxLogo } from "@/components/brand/logo";
import { SkipLink } from "@/components/ui/skip-link";
import { ArrowRightIcon } from "@/components/ui/icons";

const NAV_LINKS = [
  { label: "Home", href: ROUTES.home },
  { label: "Features", href: `${ROUTES.home}#features` },
  { label: "About", href: `${ROUTES.home}#how-it-works` },
  { label: "Contact", href: `${ROUTES.home}#faq` },
];

const FOOTER_LINKS = [
  { label: "Privacy Policy", href: ROUTES.privacy },
  { label: "Terms of Service", href: ROUTES.terms },
  { label: "Help & Support", href: ROUTES.dashboardHelp },
];

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-full flex-1 flex-col overflow-hidden bg-[#fdfaf0] fixed-light">
      <SkipLink />

      {/* Decorative ribbons, matching the approved auth references */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <svg
          viewBox="0 0 700 260"
          preserveAspectRatio="none"
          className="absolute -bottom-16 -right-24 h-64 w-[44rem] max-w-none text-accent/25"
        >
          <path
            d="M0 210 C 200 80 440 40 700 110 L700 260 L0 260 Z"
            fill="currentColor"
          />
        </svg>
        <svg
          viewBox="0 0 700 260"
          preserveAspectRatio="none"
          className="absolute -bottom-24 -right-10 h-64 w-[44rem] max-w-none text-brand-text/15"
        >
          <path
            d="M0 230 C 220 110 460 70 700 140 L700 260 L0 260 Z"
            fill="currentColor"
          />
        </svg>
      </div>

      <div className="relative z-10 flex min-h-full flex-1 flex-col">
        <header className="border-b border-black/5">
          <div className="mx-auto flex min-h-20 w-full max-w-7xl items-center justify-between gap-4 px-5 pt-[env(safe-area-inset-top)] sm:px-8">
            <Link href={ROUTES.home} className="rounded-md" aria-label="SHONAX home">
              <ShonaxLogo />
            </Link>

            <nav aria-label="Site" className="hidden items-center gap-9 md:flex">
              {NAV_LINKS.map((link) => (
                <Link
                  key={link.label}
                  href={link.href}
                  className="text-[15px] font-medium text-ink/80 transition-colors hover:text-brand-text"
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            <Link
              href={ROUTES.signup}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-strong"
            >
              Get Started
              <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </header>

        <main id="main" className="flex-1">
          {children}
        </main>

        <footer className="bg-brand text-on-brand">
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-5 py-6 sm:px-8 md:flex-row md:items-center">
            <Link
              href={ROUTES.home}
              className="inline-flex shrink-0 rounded-md"
              aria-label="SHONAX home"
            >
              <ShonaxLogo tone="light" />
            </Link>

            <span aria-hidden="true" className="hidden h-8 w-px bg-on-brand/20 md:block" />

            <nav aria-label="Legal" className="flex flex-wrap items-center gap-x-8 gap-y-2">
              {FOOTER_LINKS.map((link) => (
                <Link
                  key={link.label}
                  href={link.href}
                  className="text-sm text-on-brand/75 transition-colors hover:text-on-brand"
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            <p className="text-sm text-on-brand/75 md:ml-auto">
              Powered by{" "}
              <span className="font-bold text-accent">Royce</span>
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
