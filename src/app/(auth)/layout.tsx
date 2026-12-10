import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { PoweredByRoyce, ShonaxLogo } from "@/components/brand/logo";
import { SkipLink } from "@/components/ui/skip-link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-ivory">
      <SkipLink />
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link href={ROUTES.home} className="rounded-md" aria-label="SHONAX home">
            <ShonaxLogo />
          </Link>
          <div className="flex items-center gap-5">
            <Link
              href={ROUTES.home}
              className="text-sm font-medium text-ink/65 transition-colors hover:text-brand"
            >
              Back to website
            </Link>
            <PoweredByRoyce className="hidden sm:inline-flex" />
          </div>
        </div>
      </header>

      <main id="main" className="flex-1">
        {children}
      </main>

      <footer className="border-t border-line py-6">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-5 text-xs text-ink/70 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>&copy; SHONAX. All rights reserved.</p>
          <p>Payments Made Simple.</p>
        </div>
      </footer>
    </div>
  );
}
