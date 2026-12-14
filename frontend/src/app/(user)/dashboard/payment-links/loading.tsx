export default function PaymentLinksLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="h-14 w-14 shrink-0 rounded-2xl bg-line/70" />
          <div>
            <div className="h-7 w-44 rounded-lg bg-line" />
            <div className="mt-1.5 h-4 w-56 max-w-full rounded-full bg-line/60" />
          </div>
        </div>
        <div className="h-11 w-full rounded-full bg-line/80 sm:w-52" />
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="rounded-2xl border border-line bg-white p-4 sm:p-5">
            <div className="h-3 w-24 rounded-full bg-line/70" />
            <div className="mt-3 h-7 w-20 rounded-lg bg-line" />
            <div className="mt-2 h-3 w-3/4 rounded-full bg-line/50" />
          </div>
        ))}
      </div>

      <div className="grid gap-2 rounded-2xl border border-line bg-white p-4 sm:grid-cols-[minmax(0,1fr)_11rem_10rem_10rem_auto]">
        <div className="h-10 rounded-xl bg-ivory" />
        <div className="h-10 rounded-xl bg-ivory" />
        <div className="h-10 rounded-xl bg-ivory" />
        <div className="h-10 rounded-xl bg-ivory" />
        <div className="h-10 w-20 rounded-full bg-line/70" />
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <div className="h-11 bg-ivory/70" />
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="flex items-center gap-4 border-t border-line px-4 py-4">
            <div className="h-4 w-1/3 rounded-full bg-line/70" />
            <div className="h-4 w-20 rounded-full bg-line/50" />
            <div className="h-5 w-16 rounded-full bg-line/50" />
            <div className="ml-auto h-9 w-24 rounded-full bg-line/50" />
          </div>
        ))}
      </div>

      <span className="sr-only">Loading payment links…</span>
    </div>
  );
}
