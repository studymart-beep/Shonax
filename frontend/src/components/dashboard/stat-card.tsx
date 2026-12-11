import type { DashboardNavIcon } from "@/components/shell/dashboard-nav";
import { Badge } from "@/components/ui/feedback";

export function StatCard({
  label,
  value,
  note,
  icon: Icon,
  pending = false,
  className = "",
}: {
  label: string;
  value: string | null;
  note: string;
  icon: DashboardNavIcon;
  pending?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-line bg-white p-4 shadow-[0_18px_40px_-38px_rgba(16,61,50,0.45)] sm:p-5 ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-ink/60 sm:text-sm">{label}</p>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand sm:h-9 sm:w-9">
          <Icon className="h-4 w-4" />
        </span>
      </div>

      <p className="mt-3 break-words text-2xl font-semibold tracking-[-0.03em] text-brand tabular-nums sm:text-[1.7rem]">
        {value ?? (
          <span aria-label="Not available yet" title="Not available yet">
            &mdash;
          </span>
        )}
      </p>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        {pending ? <Badge tone="muted">Awaiting data</Badge> : null}
        <p className="text-[11px] leading-5 text-ink/60">{note}</p>
      </div>
    </div>
  );
}
