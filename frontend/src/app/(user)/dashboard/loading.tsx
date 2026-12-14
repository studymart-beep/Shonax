/**
 * Dashboard loading skeleton. This intentionally mirrors the exact
 * structure and dimensions of dashboard/page.tsx (header row, metrics
 * grid + success-rate banner, sales chart section, then the
 * recent-transactions / side-column grid) so content replacement on
 * navigation/refresh does not shift layout. Keep the two in sync.
 */
export default function DashboardLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite">
      {/* Header row: title block + period selector */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="h-8 w-64 max-w-full rounded-lg bg-line sm:h-9" />
          <div className="mt-1 h-5 w-48 max-w-full rounded-full bg-line/70" />
        </div>
        <div className="h-9 w-28 shrink-0 rounded-full bg-line/80" />
      </div>

      {/* Metrics grid: 2 cols on mobile, 4 on lg, success-rate banner */}
      <section aria-labelledby="metrics-heading">
        <h2 id="metrics-heading" className="sr-only">
          Workspace metrics
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="rounded-2xl border border-line bg-white p-4 sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="h-9 w-9 shrink-0 rounded-xl bg-line/70" />
                  <div className="h-3.5 w-16 rounded-full bg-line/80" />
                </div>
                {index === 1 ? (
                  <div className="h-8 w-24 shrink-0 rounded-lg bg-line/60" />
                ) : null}
              </div>
              <div className="mt-3 h-8 w-24 max-w-full rounded-lg bg-line sm:h-9" />
              <div className="mt-1.5">
                <div className="h-5 w-4/5 rounded-full bg-line/60" />
                <div className="mt-1 h-5 w-3/5 rounded-full bg-line/60 sm:hidden" />
              </div>
            </div>
          ))}

          <div className="col-span-2 flex items-center gap-4 rounded-2xl bg-[#F0E9FA] p-4 sm:p-5 lg:col-span-4">
            <div className="h-10 w-10 shrink-0 rounded-full bg-line/70" />
            <div className="min-w-0">
              <div className="h-4 w-28 rounded-full bg-line/80" />
              <div className="mt-1 h-8 w-16 rounded-lg bg-line" />
              <div className="mt-0.5 h-5 w-64 max-w-full rounded-full bg-line/60" />
              <div className="mt-1 h-5 w-40 max-w-full rounded-full bg-line/60 sm:hidden" />
            </div>
          </div>
        </div>
      </section>

      {/* Sales overview chart section: same heights as RevenueChart */}
      <section className="rounded-2xl border border-line bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-5 w-5 rounded-md bg-line/70" />
            <div className="h-4 w-32 rounded-full bg-line/80" />
          </div>
          <div className="h-9 w-28 shrink-0 rounded-full bg-line/70" />
        </div>
        <div className="mt-4">
          <div className="h-9 w-44 max-w-full rounded-lg bg-line" />
          <div className="mt-1 h-5 w-full max-w-md rounded-full bg-line/60" />
          <div className="mt-1 h-5 w-2/3 max-w-md rounded-full bg-line/60 sm:hidden" />
          <div className="mt-4 h-52 w-full rounded-2xl bg-line/40 sm:h-60" />
          <div className="mt-1 h-4 w-full rounded-full bg-line/50" />
        </div>
      </section>

      {/* Recent transactions + side column */}
      <div className="grid items-start gap-5 xl:grid-cols-[1.55fr_1fr]">
        <section className="rounded-2xl border border-line bg-white p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="h-4 w-44 rounded-full bg-line/80" />
              <div className="mt-1 h-3 w-56 max-w-full rounded-full bg-line/60" />
            </div>
            <div className="h-4 w-16 shrink-0 rounded-full bg-line/60" />
          </div>
          <div className="mt-5 space-y-2.5 md:hidden">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="h-[136px] rounded-xl border border-line bg-ivory/40 p-3.5"
              />
            ))}
          </div>
          <div className="mt-5 hidden space-y-0 md:block">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="h-16 border-b border-line/70" />
            ))}
          </div>
        </section>

        <div className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-4 sm:p-6">
            <div className="h-4 w-28 rounded-full bg-line/80" />
            <div className="mt-4 grid grid-cols-2 gap-3">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-[7.5rem] rounded-2xl bg-line/40" />
              ))}
            </div>
          </section>
          <section className="rounded-2xl border border-line bg-white p-4 sm:p-6">
            <div className="h-4 w-32 rounded-full bg-line/80" />
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="h-3.5 w-24 rounded-full bg-line/60" />
                <div className="h-5 w-16 rounded-full bg-line/60" />
              </div>
              <div className="h-3.5 w-full rounded-full bg-line/60" />
              <div className="h-3.5 w-2/3 rounded-full bg-line/60" />
            </div>
            <div className="mt-5 rounded-2xl border border-line bg-ivory/50 p-3.5">
              <div className="h-3.5 w-32 rounded-full bg-line/60" />
              <div className="mt-3 h-1.5 w-full rounded-full bg-line/70" />
              <div className="mt-2 h-3 w-4/5 rounded-full bg-line/60" />
            </div>
          </section>
        </div>
      </div>

      <span className="sr-only">Loading dashboard content…</span>
    </div>
  );
}
