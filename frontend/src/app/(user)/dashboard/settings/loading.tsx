export default function SettingsLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full max-w-xl space-y-3">
          <div className="h-3 w-20 rounded-full bg-line/80" />
          <div className="h-8 w-40 max-w-full rounded-lg bg-line" />
          <div className="h-3 w-full rounded-full bg-line/70" />
          <div className="h-3 w-3/4 rounded-full bg-line/70" />
        </div>
        <div className="h-6 w-28 shrink-0 rounded-full bg-line/80" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_0.9fr]">
        <div className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <div className="h-4 w-40 rounded-full bg-line" />
          <div className="mt-2 h-3 w-3/4 rounded-full bg-line/60" />

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 2 }).map((_, index) => (
              <div key={index}>
                <div className="h-3 w-20 rounded-full bg-line/70" />
                <div className="mt-2 h-11 rounded-xl bg-ivory" />
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 2 }).map((_, index) => (
              <div key={index}>
                <div className="h-3 w-24 rounded-full bg-line/70" />
                <div className="mt-2 h-11 rounded-xl bg-ivory" />
              </div>
            ))}
          </div>

          <div className="mt-5 flex items-center gap-3 border-t border-line pt-4">
            <div className="h-11 w-32 rounded-full bg-line" />
            <div className="h-3 w-40 rounded-full bg-line/60" />
          </div>
        </div>

        <div className="space-y-5">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="rounded-2xl border border-line bg-white p-5"
            >
              <div className="h-4 w-28 rounded-full bg-line" />
              <div className="mt-4 space-y-3">
                <div className="h-3 w-full rounded-full bg-line/70" />
                <div className="h-3 w-2/3 rounded-full bg-line/70" />
                <div className="h-3 w-1/2 rounded-full bg-line/70" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <span className="sr-only">Loading account settings…</span>
    </div>
  );
}
