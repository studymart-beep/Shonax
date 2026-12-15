import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { ArrowRightIcon } from "@/components/ui/icons";
import { PoweredByRoyce, ShonaxLogo } from "@/components/brand/logo";

const quickLinks = [
  // Absolute anchors keep working when the footer is rendered on a page
  // other than the landing page.
  { label: "Features", href: `${ROUTES.home}#features` },
  { label: "How It Works", href: `${ROUTES.home}#how-it-works` },
  { label: "FAQ", href: `${ROUTES.home}#faq` },
];

const accountLinks = [
  { label: "Create an Account", href: ROUTES.signup },
  { label: "Log In", href: ROUTES.login },
  { label: "Forgot Password", href: ROUTES.forgotPassword },
];

export function SiteFooter() {
  return (
    <footer data-surface="dark" className="mt-auto bg-brand text-on-brand">
      <div className="mx-auto w-full max-w-7xl px-5 pb-8 pt-14 sm:px-8 sm:pt-16">
        <div className="flex flex-col gap-10 lg:flex-row lg:items-start lg:justify-between lg:gap-14">
          <div className="max-w-sm">
            <Link
              href={ROUTES.home}
              className="inline-flex rounded-xl"
              aria-label="SHONAX home"
            >
              <ShonaxLogo tone="light" size="lg" />
            </Link>
            <p className="mt-4 text-sm font-medium text-on-brand/80">
              Collect. Manage. Grow.
            </p>
            <p className="mt-2 text-sm leading-7 text-on-brand/60">
              Payments Made Simple. Create payment links, build custom forms
              and follow every payment from one focused workspace.
            </p>
            <PoweredByRoyce tone="light" className="mt-5" />
          </div>

          <nav
            aria-label="Footer"
            className="grid grid-cols-2 gap-10 sm:gap-16"
          >
            <div>
              <h2 className="text-sm font-semibold text-on-brand">Quick Links</h2>
              <ul className="mt-4 space-y-3">
                {quickLinks.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      className="text-sm text-on-brand/65 transition-colors hover:text-on-brand"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-on-brand">Account</h2>
              <ul className="mt-4 space-y-3">
                {accountLinks.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-on-brand/65 transition-colors hover:text-on-brand"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </nav>

          <div className="lg:pt-2">
            <Link
              href={ROUTES.signup}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-accent px-6 text-sm font-semibold text-on-brand shadow-[0_16px_30px_-14px_rgba(244,119,53,0.9)] transition-colors hover:bg-accent-strong"
            >
              Get Started Today
              <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-on-brand/55 sm:flex-row sm:items-center sm:justify-between">
          <p>&copy; 2026 SHONAX. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link
              href={ROUTES.terms}
              className="transition-colors hover:text-on-brand"
            >
              Terms and Conditions
            </Link>
            <Link
              href={ROUTES.privacy}
              className="transition-colors hover:text-on-brand"
            >
              Privacy Policy
            </Link>
          </div>
          <p>Secure. Reliable. Built for Growth.</p>
        </div>
      </div>
    </footer>
  );
}
