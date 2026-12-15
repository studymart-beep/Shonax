import type { AdminCurrencyCollection } from "@shonax/backend/contracts";
import { formatMoney } from "@/lib/format";

/**
 * Per-currency collection totals. Currencies are always rendered
 * separately and never added together.
 */
export function CollectionTotals({
  collections,
  emptyLabel = "No collected payments",
}: {
  collections: AdminCurrencyCollection[] | null | undefined;
  emptyLabel?: string;
}) {
  if (!collections) {
    return <span className="text-xs text-white/40">Unavailable</span>;
  }

  if (collections.length === 0) {
    return <span className="text-xs text-white/40">{emptyLabel}</span>;
  }

  return (
    <span className="inline-flex flex-wrap justify-end gap-1.5">
      {collections.map((collection) => (
        <span
          key={collection.currency}
          title={`Gross ${formatMoney(collection.grossMinor, collection.currency)} · Refunded ${formatMoney(collection.refundedMinor, collection.currency)} · Net ${formatMoney(collection.netMinor, collection.currency)}`}
          className="inline-flex items-center gap-1 rounded-md bg-white/5 px-1.5 py-0.5 text-[11px] font-medium text-white/80 ring-1 ring-inset ring-white/10"
        >
          <span className="text-[9px] font-semibold uppercase tracking-[0.08em] text-white/45">
            {collection.currency}
          </span>
          {formatMoney(collection.netMinor, collection.currency)}
        </span>
      ))}
    </span>
  );
}
