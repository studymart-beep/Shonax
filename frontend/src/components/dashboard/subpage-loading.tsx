export function SubpageLoading({
  label,
  rows = 5,
}: {
  label: string;
  rows?: number;
}) {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full max-w-xl space-y-3">
          <div className="h-3 w-20 rounded-full bg-line/80" />
          <div className="h-8 w-48 max-w-full rounded-lg bg-line" />
          <div className="h-3 w-full rounded-full bg-line/70" />
          <div className="h-3 w-2/3 rounded-full bg-line/70" />
        </div>
        <div className="h-6 w-24 shrink-0 rounded-full bg-line/80" />
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <div className="h-12 bg-ivory/60" />
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="flex items-center gap-4 border-t border-line px-5 py-4"
          >
            <div className="h-4 w-1/4 rounded-full bg-line/70" />
            <div className="h-4 w-24 rounded-full bg-line/50" />
            <div className="h-5 w-16 rounded-full bg-line/50" />
            <div className="ml-auto h-4 w-20 rounded-full bg-line/40" />
          </div>
        ))}
      </div>

      <span className="sr-only">{label}</span>
    </div>
  );
}
