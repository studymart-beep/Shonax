import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { buttonClasses } from "@/components/ui/button";
import { MenuIcon } from "@/components/ui/icons";
import { ShonaxLogo } from "@/components/brand/logo";

const navigation = [
  { label: "Platform", href: "#platform" },
  { label: "Security", href: "#security" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-ivory/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link
          href={ROUTES.home}
          className="rounded-md"
          aria-label="SHONAX home"
        >
          <ShonaxLogo />
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-8 md:flex"
        >
          {navigation.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-ink/70 transition-colors hover:text-brand"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link
            href={ROUTES.login}
            className={buttonClasses("ghost", "sm")}
          >
            Log in
          </Link>
          <Link
            href={ROUTES.signup}
            className={buttonClasses("primary", "sm")}
          >
            Sign up
          </Link>
        </div>

        <details className="group relative md:hidden">
          <summary className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full border border-ink/10 bg-white text-brand [&::-webkit-details-marker]:hidden">
            <MenuIcon className="h-5 w-5" />
            <span className="sr-only">Open menu</span>
          </summary>

          <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-line bg-white p-2 shadow-[0_24px_60px_-30px_rgba(16,61,50,0.45)]">
            <nav aria-label="Mobile" className="flex flex-col">
              {navigation.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="rounded-xl px-3 py-2.5 text-sm font-medium text-ink/70 hover:bg-ivory hover:text-brand"
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="mt-2 grid gap-2 border-t border-line p-2 pt-4">
              <Link
                href={ROUTES.login}
                className={buttonClasses("secondary", "sm", "w-full")}
              >
                Log in
              </Link>
              <Link
                href={ROUTES.signup}
                className={buttonClasses("primary", "sm", "w-full")}
              >
                Sign up
              </Link>
              <Link
                href={ROUTES.adminLogin}
                className="rounded-xl px-3 py-2 text-center text-xs font-medium text-ink/70 hover:text-brand"
              >
                Admin sign in
              </Link>
            </div>
          </div>
        </details>
      </div>
    </header>
  );
}
