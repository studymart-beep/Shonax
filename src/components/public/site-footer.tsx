import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { PoweredByRoyce, ShonaxLogo } from "@/components/brand/logo";

const columns = [
  {
    title: "Product",
    links: [
      { label: "Platform", href: "#platform" },
      { label: "Security", href: "#security" },
    ],
  },
  {
    title: "Get started",
    links: [
      { label: "Create an account", href: ROUTES.signup },
      { label: "Sign in", href: ROUTES.login },
    ],
  },
  {
    title: "Administration",
    links: [{ label: "Admin console", href: ROUTES.adminLogin }],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-auto bg-brand text-white">
      <div className="mx-auto w-full max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:gap-16">
          <div className="max-w-md">
            <Link
              href={ROUTES.home}
              className="inline-flex rounded-md"
              aria-label="SHONAX home"
            >
              <ShonaxLogo tone="light" />
            </Link>
            <p className="mt-5 text-sm leading-7 text-white/70">
              Payments Made Simple. SHONAX brings collections, customers and
              operational oversight into one focused platform.
            </p>
            <PoweredByRoyce tone="light" className="mt-6" />
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {columns.map((column) => (
              <div key={column.title}>
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/65">
                  {column.title}
                </h2>
                <ul className="mt-4 space-y-3">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-sm text-white/70 transition-colors hover:text-white"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-white/55 sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; SHONAX. All rights reserved.
          </p>
          <p>Foundation build · Authentication and payment providers are not connected.</p>
        </div>
      </div>
    </footer>
  );
}
