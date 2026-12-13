import type { ReactNode } from "react";
import { InfoIcon } from "./icons";

type BadgeTone = "neutral" | "accent" | "dark" | "muted";

const badgeTones: Record<BadgeTone, string> = {
  neutral: "bg-brand/5 text-brand-text ring-brand/10",
  accent: "bg-accent-soft text-ink ring-accent/30",
  dark: "bg-on-brand/10 text-on-brand/75 ring-white/10",
  muted: "bg-ink/5 text-ink/65 ring-ink/10",
};

export function Badge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ring-1 ring-inset ${badgeTones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

type NoticeTone = "info" | "warning" | "dark";

const noticeTones: Record<NoticeTone, { shell: string; title: string; body: string; icon: string }> = {
  info: {
    shell: "border-brand/15 bg-brand/[0.04]",
    title: "text-brand-text",
    body: "text-ink/65",
    icon: "text-brand-text",
  },
  warning: {
    shell: "border-accent/35 bg-accent/[0.08]",
    title: "text-ink",
    body: "text-ink/65",
    icon: "text-accent-strong",
  },
  dark: {
    shell: "border-white/10 bg-on-brand/[0.04]",
    title: "text-on-brand",
    body: "text-on-brand/70",
    icon: "text-accent",
  },
};

export function Notice({
  title,
  children,
  tone = "info",
  className = "",
}: {
  title: string;
  children: ReactNode;
  tone?: NoticeTone;
  className?: string;
}) {
  const styles = noticeTones[tone];

  return (
    <div
      className={`flex gap-3 rounded-2xl border p-4 ${styles.shell} ${className}`}
    >
      <InfoIcon className={`mt-0.5 h-5 w-5 shrink-0 ${styles.icon}`} />
      <div className="min-w-0">
        <p className={`text-sm font-semibold ${styles.title}`}>{title}</p>
        <div className={`mt-1 text-sm leading-6 ${styles.body}`}>
          {children}
        </div>
      </div>
    </div>
  );
}
