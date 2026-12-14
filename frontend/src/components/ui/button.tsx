export type ButtonVariant =
  | "primary"
  | "secondary"
  | "accent"
  | "ghost"
  | "dark"
  | "darkSecondary";

export type ButtonSize = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-45";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-brand text-on-brand hover:bg-brand-strong focus-visible:ring-brand focus-visible:ring-offset-ivory",
  secondary:
    "border border-brand/15 bg-white text-brand-text hover:border-brand/30 hover:bg-brand-soft/60 focus-visible:ring-brand focus-visible:ring-offset-ivory",
  accent:
    "bg-accent text-ink hover:bg-accent-strong focus-visible:ring-brand focus-visible:ring-offset-ivory",
  ghost:
    "text-brand-text hover:bg-brand/5 focus-visible:ring-brand focus-visible:ring-offset-ivory",
  dark: "bg-white text-brand-text hover:bg-ivory focus-visible:ring-accent focus-visible:ring-offset-night",
  darkSecondary:
    "border border-white/15 bg-on-brand/5 text-on-brand hover:bg-on-brand/10 focus-visible:ring-accent focus-visible:ring-offset-night",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-9 px-4 text-xs",
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-6 text-sm sm:h-13 sm:px-7 sm:text-base",
};

export function buttonClasses(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  className = "",
): string {
  return [base, variants[variant], sizes[size], className]
    .filter(Boolean)
    .join(" ");
}
