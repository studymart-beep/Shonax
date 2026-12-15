import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { buttonClasses } from "@/components/ui/button";
import { ArrowRightIcon, MenuIcon } from "@/components/ui/icons";
import { ShonaxLogo } from "@/components/brand/logo";

const navigation = [
  // Absolute so the anchors also work from other public pages (e.g. the
  // payment result page), where the sections do not exist.
  { label: "Features", href: `${ROUTES.home}#features` },
  { label: "How It Works", href: `${ROUTES.home}#how-it-works` },
  { label: "FAQ", href: `${ROUTES.home}#faq` },
];

export function SiteHeader() {
  return (
    <header className="border-b border-line/70 bg-[#fbf8ee] fixed-light/95">
      <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center justify-between gap-4 px-5 pt-[env(safe-area-inset-top)] sm:px-8">
        <Link
          href={ROUTES.home}
          className="rounded-md"
          aria-label="SHONAX home"
        >
          <ShonaxLogo priority />
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-9 md:flex"
        >
          {navigation.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-ink/75 transition-colors hover:text-brand-text"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <Link
            href={ROUTES.login}
            className={buttonClasses("secondary", "md")}
          >
            Log In
          </Link>
          <Link
            href={ROUTES.signup}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-on-brand shadow-[0_12px_24px_-12px_rgba(244,119,53,0.8)] transition-colors hover:bg-accent-strong"
          >
            Get Started
            <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <details className="group relative md:hidden">
          <summary
            className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full border border-brand/15 bg-white text-brand-text shadow-sm [&::-webkit-details-marker]:hidden"
            aria-label="Toggle navigation menu"
          >
            <MenuIcon className="h-5 w-5" />
          </summary>

          <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-line bg-white p-2 shadow-[0_24px_60px_-30px_rgba(16,61,50,0.45)]">
            <nav aria-label="Mobile" className="flex flex-col">
              {navigation.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="rounded-xl px-3 py-2.5 text-sm font-medium text-ink/75 hover:bg-ivory hover:text-brand-text"
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="mt-2 grid gap-2 border-t border-line p-2 pt-4">
              <Link
                href={ROUTES.login}
                className={buttonClasses("secondary", "md", "w-full")}
              >
                Log In
              </Link>
              <Link
                href={ROUTES.signup}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-on-brand transition-colors hover:bg-accent-strong"
              >
                Get Started
                <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </details>
      </div>
    </header>
  );
}
