import type { ComponentProps, ReactNode } from "react";

type TextFieldProps = Omit<ComponentProps<"input">, "className" | "id"> & {
  id: string;
  label: string;
  tone?: "light" | "dark";
  className?: string;
  /** Optional control rendered inside the input, e.g. a visibility toggle. */
  trailing?: ReactNode;
};

export function TextField({
  id,
  label,
  tone = "light",
  className = "",
  trailing,
  ...props
}: TextFieldProps) {
  const isDark = tone === "dark";

  return (
    <div className={className}>
      <label
        htmlFor={id}
        className={`text-sm font-medium ${isDark ? "text-white/70" : "text-ink/70"}`}
      >
        {label}
      </label>
      <div className="relative mt-2">
        <input
          id={id}
          className={
            isDark
              ? `h-11 w-full rounded-xl border border-white/10 bg-white/5 px-3.5 text-sm text-white outline-none transition-colors placeholder:text-white/45 focus:border-accent focus:ring-2 focus:ring-accent/20 disabled:cursor-not-allowed disabled:bg-white/[0.03] disabled:text-white/70 ${trailing ? "pr-12" : ""}`
              : `h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink shadow-sm outline-none transition-colors placeholder:text-ink/45 focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-ivory/70 ${trailing ? "pr-12" : ""}`
          }
          {...props}
        />
        {trailing ? (
          <div className="absolute inset-y-0 right-1.5 flex items-center">
            {trailing}
          </div>
        ) : null}
      </div>
    </div>
  );
}
