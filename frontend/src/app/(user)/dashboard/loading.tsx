export default function DashboardLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full max-w-xl space-y-3">
          <div className="h-3 w-28 rounded-full bg-line/80" />
          <div className="h-8 w-64 max-w-full rounded-lg bg-line" />
          <div className="h-3 w-full rounded-full bg-line/70" />
          <div className="h-3 w-4/5 rounded-full bg-line/70" />
        </div>
        <div className="h-6 w-24 shrink-0 rounded-full bg-line/80" />
      </div>

      <div className="h-20 rounded-2xl border border-line bg-surface/70" />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={index}
            className="rounded-2xl border border-line bg-white p-4 sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="h-3 w-20 rounded-full bg-line/80" />
              <div className="h-8 w-8 rounded-xl bg-line/70" />
            </div>
            <div className="mt-4 h-7 w-24 max-w-full rounded-lg bg-line" />
            <div className="mt-2 h-3 w-28 max-w-full rounded-full bg-line/60" />
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <div className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2">
              <div className="h-4 w-32 rounded-full bg-line" />
              <div className="h-3 w-56 max-w-full rounded-full bg-line/60" />
            </div>
            <div className="h-8 w-36 rounded-full bg-line/70" />
          </div>
          <div className="mt-6 h-44 rounded-2xl border border-dashed border-line bg-ivory/60" />
        </div>

        <div className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <div className="h-4 w-28 rounded-full bg-line" />
          <div className="mt-5 space-y-3">
            <div className="h-3 w-full rounded-full bg-line/70" />
            <div className="h-3 w-2/3 rounded-full bg-line/70" />
          </div>
          <div className="mt-6 h-16 rounded-2xl bg-ivory" />
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-white p-5 sm:p-6">
        <div className="h-4 w-24 rounded-full bg-line" />
        <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-28 rounded-2xl bg-ivory" />
          ))}
        </div>
      </div>

      <span className="sr-only">Loading dashboard content…</span>
    </div>
  );
}
