import type { ReactNode } from "react";

export const filterInputClass =
  "h-10 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white outline-none transition-colors placeholder:text-white/40 focus:border-accent focus:ring-2 focus:ring-accent/20";

/** GET form so every filter is shareable, bookmarkable and server-rendered. */
export function FilterBar({
  action,
  children,
  resetHref,
}: {
  action: string;
  children: ReactNode;
  resetHref?: string;
}) {
  return (
    <form
      action={action}
      method="get"
      className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-night-panel p-4 sm:flex-row sm:flex-wrap sm:items-end"
    >
      {children}
      <div className="flex items-center gap-2">
        <button
          type="submit"
          className="inline-flex h-10 items-center justify-center rounded-full bg-accent px-5 text-xs font-semibold text-ink transition-colors hover:bg-accent-strong"
        >
          Apply
        </button>
        {resetHref ? (
          <a
            href={resetHref}
            className="inline-flex h-10 items-center justify-center rounded-full border border-white/10 px-4 text-xs font-medium text-white/65 transition-colors hover:bg-white/5 hover:text-white"
          >
            Reset
          </a>
        ) : null}
      </div>
    </form>
  );
}

export function FilterField({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/45">
        {label}
      </span>
      {children}
    </label>
  );
}
