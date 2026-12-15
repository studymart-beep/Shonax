import Link from "next/link";
import { LogoutButton } from "@/components/shell/logout-button";
import { ShonaxLogo } from "@/components/brand/logo";
import { AlertTriangleIcon, ShieldCheckIcon } from "@/components/ui/icons";

function ConsoleFrame({ children }: { children: React.ReactNode }) {
  return (
    <div
      data-surface="dark"
      className="flex min-h-full flex-1 flex-col items-center justify-center bg-night px-5 py-16 text-white"
    >
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <ShonaxLogo tone="light" />
        </div>
        <div className="rounded-3xl border border-white/10 bg-night-panel p-6 shadow-[0_40px_120px_-60px_rgba(0,0,0,0.9)] sm:p-8">
          {children}
        </div>
      </div>
    </div>
  );
}

export function AdminAccessDenied({ email }: { email: string }) {
  const frontendUrl =
    process.env.NEXT_PUBLIC_FRONTEND_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    "/";

  return (
    <ConsoleFrame>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent ring-1 ring-accent/20">
        <ShieldCheckIcon className="h-6 w-6" />
      </span>
      <h1 className="mt-5 text-xl font-semibold tracking-[-0.02em] text-white">
        Administrator access required
      </h1>
      <p className="mt-2 text-sm leading-7 text-white/60">
        <span className="text-white/80">{email}</span> is signed in, but this
        account does not have the administrator role. The SHONAX API enforces
        that role server-side for every admin request, so the console cannot
        show platform data for this account.
      </p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <LogoutButton className="inline-flex h-10 flex-1 items-center justify-center rounded-full bg-accent px-4 text-xs font-semibold text-ink transition-colors hover:bg-accent-strong disabled:opacity-50" />
        <Link
          href={frontendUrl}
          className="inline-flex h-10 flex-1 items-center justify-center rounded-full border border-white/15 px-4 text-xs font-medium text-white/75 transition-colors hover:bg-white/5 hover:text-white"
        >
          Go to SHONAX
        </Link>
      </div>
      <p className="mt-5 border-t border-white/10 pt-4 text-xs leading-5 text-white/45">
        If this is unexpected, sign out and use the administrator account
        provisioned for the console.
      </p>
    </ConsoleFrame>
  );
}

export function AdminConsoleUnavailable({
  message,
  email,
}: {
  message: string;
  email: string;
}) {
  return (
    <ConsoleFrame>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/10 text-amber-300 ring-1 ring-amber-400/20">
        <AlertTriangleIcon className="h-6 w-6" />
      </span>
      <h1 className="mt-5 text-xl font-semibold tracking-[-0.02em] text-white">
        Console temporarily unavailable
      </h1>
      <p className="mt-2 text-sm leading-7 text-white/60">
        Administrator access for <span className="text-white/80">{email}</span>{" "}
        could not be verified right now. The console fails closed instead of
        showing data without a server-side role check.
      </p>
      <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 font-mono text-[11px] leading-5 text-white/50">
        {message}
      </p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Link
          href="/admin"
          className="inline-flex h-10 flex-1 items-center justify-center rounded-full bg-accent px-4 text-xs font-semibold text-ink transition-colors hover:bg-accent-strong"
        >
          Retry
        </Link>
        <LogoutButton className="inline-flex h-10 flex-1 items-center justify-center rounded-full border border-white/15 px-4 text-xs font-medium text-white/75 transition-colors hover:bg-white/5 hover:text-white disabled:opacity-50" />
      </div>
    </ConsoleFrame>
  );
}
