type ShonaxLogoProps = {
  tone?: "dark" | "light";
  className?: string;
};

/**
 * SHONAX wordmark and mark. The mark uses the orange accent with the deep
 * emerald S so it stays legible on both light and dark surfaces.
 */
export function ShonaxLogo({ tone = "dark", className = "" }: ShonaxLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        viewBox="0 0 40 40"
        className="h-9 w-9 shrink-0"
        aria-hidden="true"
        focusable="false"
      >
        <rect width="40" height="40" rx="11" fill="#F47735" />
        <path
          d="M27 13.3c-1.6-1.4-3.7-2.2-6-2.2-3.4 0-5.8 1.8-5.8 4.1 0 2.2 1.7 3.3 5.5 4.2 3.3.8 4.6 1.5 4.6 3 0 1.5-1.5 2.6-3.8 2.6-2.3 0-4.4-.8-6-2.3"
          fill="none"
          stroke="#103D32"
          strokeWidth="3.4"
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`text-[1.05rem] font-semibold leading-none tracking-[0.22em] ${
          tone === "light" ? "text-white" : "text-brand"
        }`}
      >
        SHONAX
      </span>
    </span>
  );
}

type PoweredByRoyceProps = {
  tone?: "dark" | "light";
  className?: string;
};

export function PoweredByRoyce({
  tone = "dark",
  className = "",
}: PoweredByRoyceProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs ${
        tone === "light" ? "text-white/65" : "text-ink/65"
      } ${className}`}
    >
      <span>Powered by</span>
      <span className="font-semibold tracking-[0.08em]">Royce</span>
    </span>
  );
}
