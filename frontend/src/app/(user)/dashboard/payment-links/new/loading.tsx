export default function CreatePaymentLinkLoading() {
  return (
    <div className="w-full" aria-busy="true" aria-live="polite">
      <div className="h-4 w-36 rounded-full bg-line/70" />
      <div className="mt-3 h-8 w-64 max-w-full rounded-lg bg-line" />
      <div className="mt-2 h-4 w-full max-w-xl rounded-full bg-line/60" />

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
        <div className="rounded-2xl border border-line bg-white p-5 sm:p-7">
          <div className="flex items-center gap-3">
            <div className="h-7 w-7 rounded-full bg-line/70" />
            <div className="h-5 w-40 rounded-full bg-line" />
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <div className="h-16 rounded-xl bg-ivory" />
            <div className="h-16 rounded-xl bg-ivory" />
          </div>
          <div className="mt-4 h-16 max-w-[280px] rounded-xl bg-ivory" />
          <div className="mt-4 h-28 rounded-xl bg-ivory" />
          <div className="mt-7 border-t border-line pt-6">
            <div className="flex items-center gap-3">
              <div className="h-7 w-7 rounded-full bg-line/70" />
              <div className="h-5 w-44 rounded-full bg-line" />
            </div>
            <div className="mt-4 flex gap-6">
              <div className="h-4 w-24 rounded-full bg-line/60" />
              <div className="h-4 w-28 rounded-full bg-line/60" />
              <div className="h-4 w-24 rounded-full bg-line/60" />
            </div>
          </div>
        </div>

        <div className="hidden rounded-2xl border border-line bg-white p-6 lg:block">
          <div className="h-5 w-24 rounded-full bg-line" />
          <div className="mt-4 rounded-xl border border-line bg-ivory/60 p-5">
            <div className="h-6 w-28 rounded-md bg-line/70" />
            <div className="mt-4 h-5 w-2/3 rounded-full bg-line" />
            <div className="mt-2 h-3 w-1/2 rounded-full bg-line/60" />
            <div className="mt-3 h-6 w-24 rounded-lg bg-line" />
            <div className="mt-5 space-y-4">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="h-9 rounded-lg bg-line/50" />
              ))}
            </div>
            <div className="mt-5 h-11 rounded-lg bg-line/80" />
          </div>
        </div>
      </div>

      <span className="sr-only">Loading payment link form…</span>
    </div>
  );
}
