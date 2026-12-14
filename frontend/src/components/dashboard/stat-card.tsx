import type { DashboardNavIcon } from "@/components/shell/dashboard-nav";
import { Badge } from "@/components/ui/feedback";

export type StatCardTone = "white" | "green" | "blue" | "peach" | "purple";

const toneClasses: Record<
  StatCardTone,
  { shell: string; iconWrap: string; label: string; value: string }
> = {
  white: {
    shell: "border-line bg-white",
    iconWrap: "bg-brand-soft text-brand-text",
    label: "text-ink/60",
    value: "text-brand-text",
  },
  green: {
    shell: "border-transparent bg-[#E3F4E8] fixed-light",
    iconWrap: "bg-[#CBEED6] fixed-light text-brand-text",
    label: "text-ink/70",
    value: "text-ink",
  },
  blue: {
    shell: "border-transparent bg-[#E1EFFD] fixed-light",
    iconWrap: "bg-[#C9E3FA] fixed-light text-[#1D6FDC]",
    label: "text-[#1D6FDC]",
    value: "text-ink",
  },
  peach: {
    shell: "border-transparent bg-[#FDEEE1] fixed-light",
    iconWrap: "bg-[#FBDCC0] fixed-light text-accent-strong",
    label: "text-ink/70",
    value: "text-ink",
  },
  purple: {
    shell: "border-transparent bg-[#F0E9FA] fixed-light",
    iconWrap: "bg-[#E2D4F8] fixed-light text-[#7C3AED]",
    label: "text-[#7C3AED]",
    value: "text-ink",
  },
};

function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null;
  const width = 100;
  const height = 32;
  const max = Math.max(...values, 1);
  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * width;
      const y = height - 3 - (Math.max(value, 0) / max) * (height - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="h-6 w-10 max-w-full shrink-0 sm:h-8 sm:w-24"
    >
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function StatCard({
  label,
  value,
  note,
  icon: Icon,
  pending = false,
  tone = "white",
  sparkValues,
  sparkColor = "#1F9D55",
  className = "",
}: {
  label: string;
  value: string | null;
  note: string;
  icon: DashboardNavIcon;
  pending?: boolean;
  tone?: StatCardTone;
  /** Real series values (e.g. daily revenue) rendered as a mini sparkline. */
  sparkValues?: number[];
  sparkColor?: string;
  className?: string;
}) {
  const toneSet = toneClasses[tone];

  return (
    <div
      className={`min-w-0 rounded-2xl border p-4 shadow-[0_18px_40px_-38px_rgba(16,61,50,0.45)] sm:p-5 ${toneSet.shell} ${className}`}
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${toneSet.iconWrap}`}
          >
            <Icon className="h-[18px] w-[18px]" />
          </span>
          <p className={`min-w-0 truncate text-sm font-medium ${toneSet.label}`}>{label}</p>
        </div>
        {sparkValues ? <Sparkline values={sparkValues} color={sparkColor} /> : null}
      </div>

      <p
        className={`mt-3 break-words text-2xl font-semibold tracking-[-0.03em] tabular-nums sm:text-[1.7rem] ${toneSet.value}`}
      >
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
