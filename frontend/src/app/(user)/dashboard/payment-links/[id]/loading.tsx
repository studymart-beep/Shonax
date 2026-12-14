export default function PaymentLinkDetailLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite">
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-full border border-line bg-white" />
        <div className="h-6 w-36 rounded-full bg-line" />
        <div className="ml-auto flex gap-2">
          <div className="h-9 w-20 rounded-full bg-line/70" />
          <div className="h-9 w-24 rounded-full bg-line/70" />
        </div>
      </div>

      <div className="rounded-3xl border border-line bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 shrink-0 rounded-full bg-line/70" />
          <div className="min-w-0 flex-1">
            <div className="h-5 w-1/2 rounded-full bg-line" />
            <div className="mt-2 h-3 w-3/4 rounded-full bg-line/60" />
          </div>
        </div>
        <div className="mt-6 flex items-end justify-between gap-4">
          <div>
            <div className="h-3 w-24 rounded-full bg-line/60" />
            <div className="mt-2 h-8 w-36 rounded-lg bg-line" />
            <div className="mt-2 h-3 w-28 rounded-full bg-line/60" />
          </div>
          <div className="h-14 w-28 rounded-lg bg-line/50" />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="h-11 rounded-full bg-line/70" />
          <div className="h-11 rounded-full bg-line/70" />
        </div>
      </div>

      <div className="flex gap-2 border-b border-line">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="h-10 w-24 rounded-t-lg bg-line/60" />
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <div className="h-12 bg-ivory/60" />
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="flex items-center gap-4 border-t border-line px-5 py-4">
            <div className="h-4 w-1/4 rounded-full bg-line/70" />
            <div className="h-4 w-24 rounded-full bg-line/50" />
            <div className="h-5 w-16 rounded-full bg-line/50" />
            <div className="ml-auto h-4 w-20 rounded-full bg-line/40" />
          </div>
        ))}
      </div>

      <span className="sr-only">Loading payment link details…</span>
    </div>
  );
}
