export default function TransactionsLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full max-w-xl space-y-3">
          <div className="h-3 w-20 rounded-full bg-line/80" />
          <div className="h-8 w-44 max-w-full rounded-lg bg-line" />
          <div className="h-3 w-full rounded-full bg-line/70" />
          <div className="h-3 w-3/4 rounded-full bg-line/70" />
        </div>
        <div className="h-6 w-24 shrink-0 rounded-full bg-line/80" />
      </div>

      <div className="space-y-2.5 md:hidden">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-[116px] rounded-xl border border-line bg-ivory/40 p-3.5" />
        ))}
      </div>

      <div className="hidden overflow-hidden rounded-2xl border border-line bg-white md:block">
        <div className="h-12 bg-ivory/60" />
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="flex items-center gap-4 border-t border-line px-5 py-4">
            <div className="h-4 w-1/4 rounded-full bg-line/70" />
            <div className="h-4 w-28 rounded-full bg-line/50" />
            <div className="h-4 w-24 rounded-full bg-line/50" />
            <div className="ml-auto h-5 w-16 rounded-full bg-line/50" />
          </div>
        ))}
      </div>

      <span className="sr-only">Loading transactions…</span>
    </div>
  );
}
