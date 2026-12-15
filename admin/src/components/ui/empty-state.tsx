import type { ReactNode } from "react";

export function EmptyState({
  title,
  description,
  icon,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-10 text-center">
      {icon ? (
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/5 text-white/55 ring-1 ring-white/10">
          {icon}
        </span>
      ) : null}
      <p className="mt-3 text-sm font-semibold text-white">{title}</p>
      {description ? (
        <p className="mt-1.5 max-w-md text-xs leading-5 text-white/55">
          {description}
        </p>
      ) : null}
    </div>
  );
}
