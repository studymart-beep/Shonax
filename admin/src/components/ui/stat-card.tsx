import type { ComponentType, ReactNode, SVGProps } from "react";

type StatTone = "neutral" | "accent" | "positive" | "warning" | "negative";

const toneClasses: Record<StatTone, string> = {
  neutral: "bg-white/5 text-white/70 ring-white/10",
  accent: "bg-accent/10 text-accent ring-accent/20",
  positive: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/20",
  warning: "bg-amber-400/10 text-amber-300 ring-amber-400/20",
  negative: "bg-rose-400/10 text-rose-300 ring-rose-400/20",
};

export function StatCard({
  label,
  value,
  note,
  icon: Icon,
  tone = "neutral",
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  icon?: ComponentType<SVGProps<SVGSVGElement>>;
  tone?: StatTone;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-night-panel p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-white/55">
          {label}
        </p>
        {Icon ? (
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${toneClasses[tone]}`}
          >
            <Icon className="h-4 w-4" />
          </span>
        ) : null}
      </div>
      <div className="mt-3 text-xl font-semibold tracking-[-0.02em] text-white sm:text-2xl">
        {value}
      </div>
      {note ? (
        <p className="mt-2 text-xs leading-5 text-white/55">{note}</p>
      ) : null}
    </div>
  );
}
