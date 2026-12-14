import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LinkActionsMenu } from "@/components/dashboard/link-actions-menu";
import { buttonClasses } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Notice } from "@/components/ui/feedback";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  LinkIcon,
  PlusIcon,
} from "@/components/ui/icons";
import {
  getPaymentLinksSummary,
  listPaymentLinks,
} from "@/lib/api/resources";
import {
  formatDashboardDate,
  formatMinorCurrency,
} from "@/lib/dashboard/format";
import { getDisplayFormat } from "@/lib/dashboard/preferences";
import { buildPaymentLinkUrl } from "@/lib/payments/links";
import { customerFieldOptions } from "@/lib/payments/report";
import { getConfiguredSiteUrl, siteUrlFromHeaders } from "@/lib/site-url";
import {
  ROUTES,
  paymentLinkDetailRoute,
  paymentLinkEditRoute,
} from "@/lib/routes";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Payment Links",
  description: "Create and manage your payment links.",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 10;

type LinkFilter = "" | "active" | "inactive" | "expired";

const STATUS_OPTIONS: { id: LinkFilter; label: string }[] = [
  { id: "", label: "All statuses" },
  { id: "active", label: "Active" },
  { id: "inactive", label: "Inactive" },
  { id: "expired", label: "Expired" },
];

function normalizeFilter(value: string | undefined): LinkFilter {
  if (value === "disabled") return "inactive";
  return value === "active" || value === "inactive" || value === "expired"
    ? value
    : "";
}

function normalizeDate(value: string | undefined): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? "" : value;
}

function startOfDay(value: string): string {
  return new Date(`${value}T00:00:00.000Z`).toISOString();
}

function endOfDay(value: string): string {
  return new Date(`${value}T23:59:59.999Z`).toISOString();
}

function statusPill(status: "active" | "disabled" | "expired") {
  if (status === "active") {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-[#D8F3DC] fixed-light px-2.5 py-1 text-[11px] font-semibold text-[#137333]">
        Active
      </span>
    );
  }
  if (status === "expired") {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent-strong">
        Expired
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-ink/5 px-2.5 py-1 text-[11px] font-semibold text-ink/60">
      Inactive
    </span>
  );
}

function pageHref(
  page: number,
  filters: { q: string; status: LinkFilter; from: string; to: string },
): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status) params.set("status", filters.status);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (page > 1) params.set("page", String(page));
  const suffix = params.toString();
  return suffix
    ? `${ROUTES.dashboardPaymentLinks}?${suffix}`
    : ROUTES.dashboardPaymentLinks;
}

/** Page numbers around the current page, with gaps collapsed. */
function pageWindow(current: number, total: number): (number | "gap")[] {
  const wanted = new Set<number>([1, total, current, current - 1, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((page) => wanted.add(page));
  if (current >= total - 2) {
    [total - 1, total - 2, total - 3].forEach((page) => wanted.add(page));
  }
  const pages = [...wanted]
    .filter((page) => page >= 1 && page <= total)
    .sort((a, b) => a - b);

  const output: (number | "gap")[] = [];
  let previous = 0;
  for (const page of pages) {
    if (previous && page - previous > 1) output.push("gap");
    output.push(page);
    previous = page;
  }
  return output;
}

function SummaryCard({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
        {label}
      </p>
      <div className="mt-2 min-w-0 text-ink">{children}</div>
      {hint ? <p className="mt-1.5 text-xs leading-5 text-ink/50">{hint}</p> : null}
    </div>
  );
}

function CollectedAmount({
  collected,
  format,
}: {
  collected: {
    currency: string;
    netCollectedMinor: number;
    refundedMinor: number;
  }[];
  format: Awaited<ReturnType<typeof getDisplayFormat>>;
}) {
  if (collected.length === 0) {
    return <p className="text-2xl font-semibold tabular-nums text-brand-text">0</p>;
  }
  return (
    <div className="space-y-0.5">
      {collected.slice(0, 2).map((total) => (
        <div key={total.currency}>
          <p className="break-words text-xl font-semibold leading-tight tabular-nums text-brand-text">
            {formatMinorCurrency(total.netCollectedMinor, total.currency, format)}
          </p>
          {total.refundedMinor > 0 ? (
            <p className="text-[11px] text-ink/50">
              {formatMinorCurrency(total.refundedMinor, total.currency, format)} refunded
            </p>
          ) : null}
        </div>
      ))}
      {collected.length > 2 ? (
        <p className="text-xs font-medium text-ink/50">
          +{collected.length - 2} more currencies
        </p>
      ) : null}
    </div>
  );
}

export default async function PaymentLinksPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    deleted?: string;
    q?: string;
    status?: string;
    from?: string;
    to?: string;
    page?: string;
  }>;
}) {
  await requireVerifiedUser();
  const format = await getDisplayFormat();
  const params = await searchParams;
  const q = (params.q ?? "").trim().slice(0, 100);
  const filter = normalizeFilter(params.status);
  const from = normalizeDate(params.from);
  const to = normalizeDate(params.to);
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const [result, summaryResult] = await Promise.all([
    listPaymentLinks({
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
      search: q || undefined,
      status: filter || undefined,
      from: from ? startOfDay(from) : undefined,
      to: to ? endOfDay(to) : undefined,
    }),
    getPaymentLinksSummary(),
  ]);
  const siteUrl = getConfiguredSiteUrl() ?? siteUrlFromHeaders(await headers());

  const links = result.ok ? result.data : [];
  const total = result.ok ? (result.pagination?.total ?? links.length) : links.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const summary = summaryResult.ok ? summaryResult.data : null;
  const filtered = Boolean(q || filter || from || to);

  // A stale or hand-edited page number must never render the "no links yet"
  // empty state when links exist on an earlier page.
  if (result.ok && total > 0 && page > totalPages) {
    redirect(pageHref(totalPages, { q, status: filter, from, to }));
  }

  const errorNotice =
    params.error === "delete_has_payments"
      ? {
          title: "This link was not deleted",
          body: "It has payment records, so it is kept for financial record retention. Use Deactivate Link to stop new payments instead.",
        }
      : params.error === "delete"
        ? {
            title: "The link could not be deleted",
            body: "Nothing was removed. Please try again, or deactivate the link instead.",
          }
        : params.error === "missing-link"
          ? {
              title: "Link not found",
              body: "The payment link could not be identified. Nothing was changed.",
            }
          : params.error
            ? {
                title: "That action could not be completed",
                body: "Nothing was changed. Please try again.",
              }
            : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#DFF3E4] fixed-light text-brand-text">
            <LinkIcon className="h-7 w-7" />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-[-0.02em] text-ink">
              Payment Links
            </h1>
            <p className="mt-0.5 text-sm text-ink/60">
              Create and manage your payment links.
            </p>
          </div>
        </div>
        <Link
          href={ROUTES.dashboardPaymentLinksNew}
          className={buttonClasses("primary", "md", "w-full shrink-0 sm:w-auto")}
        >
          <PlusIcon className="h-4 w-4" />
          Create Payment Link
        </Link>
      </div>

      {params.deleted === "1" ? (
        <Notice tone="info" title="Payment link deleted">
          The link and its empty checkout form were removed. No payment records
          were affected.
        </Notice>
      ) : null}

      {errorNotice ? (
        <Notice tone="warning" title={errorNotice.title}>
          {errorNotice.body}
        </Notice>
      ) : null}

      <section aria-label="Payment link totals" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <SummaryCard
          label="Total Links"
          hint={summary ? "Every link in your account" : "Live totals are unavailable right now."}
        >
          <p className="text-2xl font-semibold tabular-nums">
            {summary ? summary.totalLinks : "—"}
          </p>
        </SummaryCard>
        <SummaryCard label="Total Clicks" hint="Click tracking is not recorded by the backend yet.">
          <p className="text-xl font-semibold text-ink/45">Not tracked</p>
        </SummaryCard>
        <SummaryCard
          label="Successful Payments"
          hint={
            summary
              ? summary.partiallyRefundedPayments + summary.refundedPayments > 0
                ? `Confirmed payments only · ${summary.partiallyRefundedPayments} partially refunded · ${summary.refundedPayments} refunded`
                : "Confirmed payments only"
              : "Live totals are unavailable right now."
          }
        >
          <p className="text-2xl font-semibold tabular-nums">
            {summary ? summary.successfulPayments : "—"}
          </p>
        </SummaryCard>
        <SummaryCard
          label="Total Amount"
          hint={
            summary && summary.collected.length > 1
              ? "Net collected after refunds, per currency; never added together"
              : summary
                ? "Net collected after refunds"
                : "Live totals are unavailable right now."
          }
        >
          {summary ? (
            <CollectedAmount collected={summary.collected} format={format} />
          ) : (
            <p className="text-2xl font-semibold text-ink/45">—</p>
          )}
        </SummaryCard>
      </section>

      <form
        method="get"
        aria-label="Search and filter payment links"
        className="grid gap-2 rounded-2xl border border-line bg-white p-3 sm:grid-cols-[minmax(0,1fr)_11rem_10rem_10rem_auto] sm:items-end sm:p-4"
      >
        <div className="min-w-0">
          <label htmlFor="link-search" className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            Search
          </label>
          <input
            id="link-search"
            name="q"
            defaultValue={q}
            maxLength={100}
            placeholder="Search title, code or description"
            className="mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink outline-none transition placeholder:text-ink/35 focus:border-brand focus:ring-2 focus:ring-brand/15"
          />
        </div>

        <div>
          <label htmlFor="link-status" className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            Status
          </label>
          <select
            id="link-status"
            name="status"
            defaultValue={filter}
            className="mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.id || "all"} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="link-from" className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            From
          </label>
          <input
            id="link-from"
            name="from"
            type="date"
            defaultValue={from}
            className="mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
          />
        </div>

        <div>
          <label htmlFor="link-to" className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            To
          </label>
          <input
            id="link-to"
            name="to"
            type="date"
            defaultValue={to}
            className="mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
          />
        </div>

        <div className="flex items-center gap-2">
          <button type="submit" className={buttonClasses("secondary", "sm", "h-10 flex-1 sm:flex-none")}>
            Apply
          </button>
          {filtered ? (
            <Link
              href={ROUTES.dashboardPaymentLinks}
              className={buttonClasses("ghost", "sm", "h-10")}
            >
              Clear
            </Link>
          ) : null}
        </div>
      </form>

      {!result.ok ? (
        <Notice tone="warning" title="Payment links are unavailable">
          {result.reason === "not_configured"
            ? "This part of SHONAX is temporarily unavailable. Please try again later."
            : result.message}{" "}
          No example links are displayed.
        </Notice>
      ) : links.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-white px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-text">
            <LinkIcon className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-ink">
            {filtered ? "No links match these filters" : "No payment links yet"}
          </h2>
          <p className="mt-2 max-w-md text-sm leading-7 text-ink/60">
            {filtered
              ? "Try a different search term, status or date range."
              : "Create your first link to start collecting payments. No placeholder links are generated."}
          </p>
          {filtered ? (
            <Link
              href={ROUTES.dashboardPaymentLinks}
              className={buttonClasses("secondary", "sm", "mt-5")}
            >
              Clear filters
            </Link>
          ) : (
            <Link
              href={ROUTES.dashboardPaymentLinksNew}
              className={buttonClasses("primary", "sm", "mt-5")}
            >
              <PlusIcon className="h-4 w-4" />
              Create payment link
            </Link>
          )}
        </section>
      ) : (
        <>
          {/* Desktop table */}
          <section className="hidden overflow-hidden rounded-2xl border border-line bg-white shadow-[0_18px_40px_-38px_rgba(16,61,50,0.45)] md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-ivory/70 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink/55">
                  <tr>
                    <th scope="col" className="px-4 py-3">Title</th>
                    <th scope="col" className="px-4 py-3">Amount</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="px-4 py-3">Clicks</th>
                    <th scope="col" className="px-4 py-3">Payments</th>
                    <th scope="col" className="px-4 py-3">Created</th>
                    <th scope="col" className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {links.map((link) => {
                    const shareUrl = buildPaymentLinkUrl(siteUrl, link.code);
                    return (
                      <tr key={link.id} className="align-top">
                        <td className="max-w-[18rem] px-4 py-4">
                          <Link
                            href={paymentLinkDetailRoute(link.id)}
                            className="font-semibold text-ink transition-colors hover:text-brand-text"
                          >
                            {link.title}
                          </Link>
                          <p className="mt-0.5 truncate font-mono text-[11px] text-ink/45">
                            {link.code}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 font-medium tabular-nums">
                          {formatMinorCurrency(link.amountMinor, link.currency, format)}
                        </td>
                        <td className="px-4 py-4">{statusPill(link.status)}</td>
                        <td className="px-4 py-4 text-xs text-ink/45" title="Click tracking is not recorded by the backend yet.">
                          Not tracked
                        </td>
                        <td className="px-4 py-4">
                          <span className="font-semibold tabular-nums text-brand-text">
                            {link.stats.successfulPayments}
                          </span>
                          <span className="block text-[11px] text-ink/45">
                            {link.stats.pendingPayments} pending
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-xs text-ink/60">
                          {formatDashboardDate(link.createdAt, format)}
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex items-center justify-end gap-1.5">
                            {shareUrl ? (
                              <CopyButton
                                value={shareUrl}
                                label="Copy Link"
                                copiedLabel="Copied"
                                variant="ghost"
                              />
                            ) : null}
                            <LinkActionsMenu
                              linkId={link.id}
                              title={link.title}
                              shareUrl={shareUrl}
                              detailHref={paymentLinkDetailRoute(link.id)}
                              editHref={paymentLinkEditRoute(link.id)}
                              canDeactivate={link.status !== "disabled"}
                              reportCustomerFields={customerFieldOptions(link)}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Mobile cards */}
          <ul className="space-y-3 md:hidden">
            {links.map((link) => {
              const shareUrl = buildPaymentLinkUrl(siteUrl, link.code);
              return (
                <li
                  key={link.id}
                  className="rounded-2xl border border-line bg-white p-4 shadow-[0_18px_40px_-38px_rgba(16,61,50,0.45)]"
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#DFF3E4] fixed-light text-brand-text">
                      <LinkIcon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={paymentLinkDetailRoute(link.id)}
                        className="break-words text-sm font-bold leading-snug text-ink"
                      >
                        {link.title}
                      </Link>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-ink/45">
                        {link.code}
                      </p>
                    </div>
                    {statusPill(link.status)}
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl bg-ivory/70 px-3 py-2">
                      <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ink/50">Amount</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                        {formatMinorCurrency(link.amountMinor, link.currency, format)}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-ivory/70 px-3 py-2">
                      <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ink/50">Payments</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums text-brand-text">
                        {link.stats.successfulPayments} paid
                      </dd>
                    </div>
                    <div className="rounded-xl bg-ivory/70 px-3 py-2">
                      <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ink/50">Clicks</dt>
                      <dd className="mt-0.5 text-ink/45">Not tracked</dd>
                    </div>
                    <div className="rounded-xl bg-ivory/70 px-3 py-2">
                      <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ink/50">Created</dt>
                      <dd className="mt-0.5 text-ink/65">
                        {formatDashboardDate(link.createdAt, format)}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
                    {shareUrl ? (
                      <CopyButton
                        value={shareUrl}
                        label="Copy Link"
                        copiedLabel="Copied"
                        variant="ghost"
                      />
                    ) : (
                      <span />
                    )}
                    <LinkActionsMenu
                      linkId={link.id}
                      title={link.title}
                      shareUrl={shareUrl}
                      detailHref={paymentLinkDetailRoute(link.id)}
                      editHref={paymentLinkEditRoute(link.id)}
                      canDeactivate={link.status !== "disabled"}
                      reportCustomerFields={customerFieldOptions(link)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {result.ok && totalPages > 1 ? (
        <nav
          aria-label="Payment link pages"
          className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-xs text-ink/60 sm:flex-row"
        >
          <span>
            Page {page} of {totalPages} · {total} {total === 1 ? "link" : "links"}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {page > 1 ? (
              <Link
                href={pageHref(page - 1, { q, status: filter, from, to })}
                className={buttonClasses("secondary", "sm", "h-8 px-3")}
                aria-label="Previous page"
              >
                <ChevronLeftIcon className="h-4 w-4" />
                Prev
              </Link>
            ) : null}
            {pageWindow(page, totalPages).map((entry, index) =>
              entry === "gap" ? (
                <span key={`gap-${index}`} className="px-1 text-ink/40" aria-hidden="true">
                  …
                </span>
              ) : entry === page ? (
                <span
                  key={entry}
                  aria-current="page"
                  className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-brand px-2 font-semibold text-on-brand"
                >
                  {entry}
                </span>
              ) : (
                <Link
                  key={entry}
                  href={pageHref(entry, { q, status: filter, from, to })}
                  className="inline-flex h-8 min-w-8 items-center justify-center rounded-full px-2 font-semibold text-ink/65 transition-colors hover:bg-brand-soft hover:text-brand-text"
                >
                  {entry}
                </Link>
              ),
            )}
            {page < totalPages ? (
              <Link
                href={pageHref(page + 1, { q, status: filter, from, to })}
                className={buttonClasses("secondary", "sm", "h-8 px-3")}
                aria-label="Next page"
              >
                Next
                <ChevronRightIcon className="h-4 w-4" />
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}

      {result.ok && links.length > 0 ? (
        <Notice tone="info" title="Checkout readiness">
          Customers pay through guest checkout. Only confirmed payments are
          counted as successful.
        </Notice>
      ) : null}
    </div>
  );
}
