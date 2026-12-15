import { formatStatusLabel } from "@/lib/format";

type PillTone = "positive" | "warning" | "negative" | "info" | "muted" | "accent";

const tones: Record<PillTone, string> = {
  positive: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/20",
  warning: "bg-amber-400/10 text-amber-300 ring-amber-400/20",
  negative: "bg-rose-400/10 text-rose-300 ring-rose-400/20",
  info: "bg-sky-400/10 text-sky-300 ring-sky-400/20",
  accent: "bg-accent/10 text-accent ring-accent/20",
  muted: "bg-white/5 text-white/60 ring-white/10",
};

function toneForStatus(status: string): PillTone {
  switch (status.toLowerCase()) {
    case "successful":
    case "paid":
    case "active":
    case "collected":
    case "processed":
    case "won":
    case "succeeded":
    case "admin":
      return "positive";
    case "pending":
    case "processing":
    case "requires_action":
    case "accrued":
    case "invoiced":
    case "under_review":
    case "open":
      return "warning";
    case "failed":
    case "cancelled":
    case "lost":
      return "negative";
    case "refunded":
    case "partially_refunded":
    case "disputed":
      return "info";
    case "disabled":
    case "expired":
    case "waived":
      return "muted";
    default:
      return "muted";
  }
}

export function StatusPill({
  status,
  tone,
  label,
}: {
  status: string;
  tone?: PillTone;
  label?: string;
}) {
  const resolvedTone = tone ?? toneForStatus(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset ${tones[resolvedTone]}`}
    >
      <span className="h-1 w-1 rounded-full bg-current" />
      {label ?? formatStatusLabel(status)}
    </span>
  );
}
