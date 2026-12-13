import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { PaymentStatus } from "@shonax/backend/contracts";
import { headers } from "next/headers";
import {
  disablePaymentLinkAction,
  reopenPaymentLinkAction,
} from "@/app/actions/payment-links";
import { buttonClasses } from "@/components/ui/button";
import { LinkDetailTabs } from "@/components/dashboard/link-detail-tabs";
import { ShareViaLinks } from "@/components/dashboard/share-via-links";
import { CopyButton } from "@/components/ui/copy-button";
import { ShareButton } from "@/components/ui/share-button";
import { Badge, Notice } from "@/components/ui/feedback";
import {
  ArrowLeftIcon,
  CheckIcon,
  InfoIcon,
  LinkIcon,
} from "@/components/ui/icons";
import {
  getPaymentLink,
  getPaymentLinkAudit,
  getPaymentLinkStats,
  listPaymentLinkPayments,
  listPaymentLinkSubmissions,
} from "@/lib/api/resources";
import {
  formatDashboardDate,
  formatDashboardDateTime,
  formatMinorCurrency,
} from "@/lib/dashboard/format";
import { getDisplayFormat } from "@/lib/dashboard/preferences";
import { bucketByDay } from "@/lib/dashboard/metrics";
import {
  buildPaymentLinkUrl,
  isoToDateTimeLocal,
  paymentLinkStatusLabel,
} from "@/lib/payments/links";
import { getConfiguredSiteUrl, siteUrlFromHeaders } from "@/lib/site-url";
import {
  ROUTES,
  paymentLinkDetailRoute,
  paymentLinkEditRoute,
} from "@/lib/routes";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Payment Link Details",
  description: "Payment link performance and audit trail.",
  robots: { index: false, follow: false },
};

const PAYMENTS_PAGE_SIZE = 50;

function statusTone(status: string) {
  if (status === "successful") return "neutral" as const;
  if (status === "failed" || status === "cancelled") return "accent" as const;
  if (status === "pending" || status === "processing" || status === "requires_action") {
    return "muted" as const;
  }
  return "neutral" as const;
}

function paymentStatusLabel(status: PaymentStatus): string {
  return status.replace(/_/g, " ");
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function auditLabel(action: string): string {
  return action
    .replace(/^payment_link\./, "")
    .replace(/\./g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export default async function PaymentLinkDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ error?: string; created?: string; paymentsOffset?: string }>;
}) {
  await requireVerifiedUser();
  const format = await getDisplayFormat();
  const { id } = await params;
  const query = searchParams ? await searchParams : {};
  const pageError = query.error;
  const justCreated = query.created === "1";
  const paymentsOffset = Math.max(
    0,
    Number.parseInt(query.paymentsOffset ?? "0", 10) || 0,
  );

  function paymentsHref(nextOffset: number): string {
    const sp = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (key === "paymentsOffset") continue;
      if (value !== undefined) sp.set(key, value);
    }
    if (nextOffset > 0) sp.set("paymentsOffset", String(nextOffset));
    const suffix = sp.toString();
    const base = paymentLinkDetailRoute(id);
    return suffix ? `${base}?${suffix}` : base;
  }

  const linkResult = await getPaymentLink(id);
  if (!linkResult.ok) {
    if (linkResult.reason === "not_found") notFound();
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <Link
            href={ROUTES.dashboardPaymentLinks}
            aria-label="Back to payment links"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink transition-colors hover:text-brand-text"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <h1 className="text-xl font-bold tracking-[-0.02em] text-ink">
            Link Details
          </h1>
        </div>
        <Notice tone="warning" title="Payment link is unavailable">
          {linkResult.message}
        </Notice>
      </div>
    );
  }

  const link = linkResult.data;
  const [statsResult, paymentsResult, auditResult, submissionsResult] = await Promise.all([
    getPaymentLinkStats(id),
    listPaymentLinkPayments(id, { limit: PAYMENTS_PAGE_SIZE, offset: paymentsOffset }),
    getPaymentLinkAudit(id),
    listPaymentLinkSubmissions(id),
  ]);
  const submissions = submissionsResult.ok ? submissionsResult.data : [];
  const stats = statsResult.ok ? statsResult.data : null;
  const statsError = !statsResult.ok;
  const statsErrorMessage = statsResult.ok
    ? null
    : statsResult.reason === "not_configured"
      ? "Link statistics are temporarily unavailable. Please try again later."
      : statsResult.message;
  const payments = paymentsResult.ok ? paymentsResult.data : [];
  const paymentsTotal = paymentsResult.ok
    ? (paymentsResult.pagination?.total ?? payments.length)
    : payments.length;
  const paymentsTotalPages = Math.max(1, Math.ceil(paymentsTotal / PAYMENTS_PAGE_SIZE));
  const audit = auditResult.ok ? auditResult.data : [];
  const siteUrl = getConfiguredSiteUrl() ?? siteUrlFromHeaders(await headers());
  const shareUrl = buildPaymentLinkUrl(siteUrl, link.code);
  const fieldLabels = new Map(
    link.customFields.map((field) => [field.id, field.label]),
  );


  const collectedTotals = stats?.collected ?? [];
  const primaryTotal =
    collectedTotals.find((total) => total.currency === link.currency) ??
    (collectedTotals.length === 1 ? collectedTotals[0] : null);
  const otherTotals = primaryTotal
    ? collectedTotals.filter((total) => total !== primaryTotal)
    : collectedTotals;
  const dayBuckets = bucketByDay(
    payments.filter((payment) => payment.status === "successful"),
    7,
  );
  const maxDayCount = Math.max(...dayBuckets.map((bucket) => bucket.count), 1);

  const paymentsPanel = (
      <section className="overflow-hidden rounded-2xl border border-line bg-white">
        <div className="border-b border-line px-5 py-4 sm:px-6">
          <h2 className="sr-only">Payments on this link</h2>
          <p className="text-xs leading-5 text-ink/60">
            Only confirmed payments are marked successful. Amounts and
            customers below belong to this link only.
          </p>
        </div>
        {paymentsResult.ok ? (
          payments.length === 0 ? (
            <p className="p-6 text-sm text-ink/55">No payments yet.</p>
          ) : (
            <>
              <ul className="space-y-2.5 p-4 sm:p-5 md:hidden">
                {payments.map((payment) => (
                  <li
                    key={payment.id}
                    className="rounded-xl border border-line bg-ivory/40 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#DCE9F7] fixed-light text-[11px] font-bold text-[#2B5C8A]"
                        >
                          {(payment.customerName ?? "?").trim().charAt(0).toUpperCase() || "?"}
                        </span>
                        <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-ink">
                          {payment.customerName ?? "Guest customer"}
                        </p>
                        <p className="mt-0.5 break-all text-xs text-ink/50">
                          {payment.customerEmail ?? payment.customerPhone ?? "—"}
                        </p>
                        </div>
                      </div>
                      <Badge tone={statusTone(payment.status)}>
                        {paymentStatusLabel(payment.status)}
                      </Badge>
                    </div>
                    {Object.entries(payment.customFields).length > 0 ? (
                      <dl className="mt-2 space-y-1">
                        {Object.entries(payment.customFields).map(
                          ([fieldId, value]) => (
                            <div key={fieldId} className="break-words text-xs text-ink/55">
                              <dt className="inline font-medium text-ink/60">
                                {fieldLabels.get(fieldId) ?? fieldId}:{" "}
                              </dt>
                              <dd className="inline">{value}</dd>
                            </div>
                          ),
                        )}
                      </dl>
                    ) : null}
                    <p className="mt-2 break-all font-mono text-[11px] text-ink/60">
                      {payment.reference}
                    </p>
                    <div className="mt-3 flex items-end justify-between gap-3">
                      <div>
                        <p className="font-semibold text-ink">
                          {formatMinorCurrency(payment.amountMinor, payment.currency, format)}
                        </p>
                        {payment.baseCurrency &&
                        payment.baseAmountMinor !== null &&
                        payment.baseCurrency !== payment.currency ? (
                          <p className="text-xs text-ink/50">
                            {formatMinorCurrency(
                              payment.baseAmountMinor,
                              payment.baseCurrency,
                              format,
                            )}{" "}
                            base
                          </p>
                        ) : null}
                      </div>
                      <div className="text-right text-[11px] text-ink/60">
                        <p>{formatDashboardDateTime(payment.createdAt, format)}</p>
                        <p>
                          {payment.verifiedAt
                            ? `Verified ${formatDashboardDate(payment.verifiedAt, format)}`
                            : "Not verified yet"}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-ivory/60 text-[11px] uppercase tracking-[0.1em] text-ink/55">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Customer</th>
                    <th className="px-5 py-3 font-semibold">Reference</th>
                    <th className="px-5 py-3 font-semibold">Amount</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 font-semibold">Created</th>
                    <th className="px-5 py-3 font-semibold">Verified</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="px-5 py-3">
                        <p className="font-medium text-ink">
                          {payment.customerName ?? "Guest customer"}
                        </p>
                        <p className="text-xs text-ink/50">
                          {payment.customerEmail ?? payment.customerPhone ?? "—"}
                        </p>
                        {Object.entries(payment.customFields).length > 0 ? (
                          <dl className="mt-2 space-y-1">
                            {Object.entries(payment.customFields).map(
                              ([fieldId, value]) => (
                                <div key={fieldId} className="text-xs text-ink/55">
                                  <dt className="inline font-medium text-ink/60">
                                    {fieldLabels.get(fieldId) ?? fieldId}:{" "}
                                  </dt>
                                  <dd className="inline">{value}</dd>
                                </div>
                              ),
                            )}
                          </dl>
                        ) : null}
                      </td>
                      <td className="px-5 py-3 font-mono text-[11px] text-ink/60">
                        {payment.reference}
                      </td>
                      <td className="px-5 py-3">
                        <p className="font-semibold text-ink">
                          {formatMinorCurrency(payment.amountMinor, payment.currency, format)}
                        </p>
                        {payment.baseCurrency &&
                        payment.baseAmountMinor !== null &&
                        payment.baseCurrency !== payment.currency ? (
                          <p className="text-xs text-ink/50">
                            {formatMinorCurrency(
                              payment.baseAmountMinor,
                              payment.baseCurrency,
                              format,
                            )}{" "}
                            base
                          </p>
                        ) : null}
                      </td>
                      <td className="px-5 py-3">
                        <Badge tone={statusTone(payment.status)}>
                          {paymentStatusLabel(payment.status)}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 text-xs text-ink/60">
                        {formatDashboardDate(payment.createdAt, format)}
                      </td>
                      <td className="px-5 py-3 text-xs text-ink/60">
                        {payment.verifiedAt
                          ? formatDashboardDate(payment.verifiedAt, format)
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )
        ) : (
          <p className="p-6 text-sm text-ink/55">{paymentsResult.message}</p>
        )}
        {paymentsResult.ok && (paymentsTotalPages > 1 || paymentsOffset > 0) ? (
          <nav
            aria-label="Link payment pages"
            className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-xs text-ink/60 sm:px-5"
          >
            <span>
              Page {Math.floor(paymentsOffset / PAYMENTS_PAGE_SIZE) + 1} of{" "}
              {paymentsTotalPages}
            </span>
            <div className="flex items-center gap-2">
              {paymentsOffset > 0 ? (
                <Link
                  href={paymentsHref(Math.max(0, paymentsOffset - PAYMENTS_PAGE_SIZE))}
                  className={buttonClasses("secondary", "sm")}
                >
                  Previous
                </Link>
              ) : null}
              {paymentsOffset + PAYMENTS_PAGE_SIZE < paymentsTotal ? (
                <Link
                  href={paymentsHref(paymentsOffset + PAYMENTS_PAGE_SIZE)}
                  className={buttonClasses("secondary", "sm")}
                >
                  Next
                </Link>
              ) : null}
            </div>
          </nav>
        ) : null}
      </section>
  );

  const summaryPanel = (
    <div className="space-y-5">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-line bg-white p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            Link amount
          </p>
          <p className="mt-2 text-2xl font-semibold text-brand-text">
            {formatMinorCurrency(link.amountMinor, link.currency, format)}
          </p>
          <p className="mt-1 text-xs text-ink/50">{link.currency} pricing currency</p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            Verified payments
          </p>
          <p className="mt-2 text-2xl font-semibold text-ink">
            {statsError ? "—" : (stats?.successfulPayments ?? 0)}
          </p>
          <p className="mt-1 text-xs text-ink/50">
            {statsError ? "—" : (stats?.pendingPayments ?? 0)} pending ·{" "}
            {statsError ? "—" : (stats?.failedPayments ?? 0)} failed
          </p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            Last payment
          </p>
          <p className="mt-2 text-sm font-semibold text-ink">
            {statsError
              ? "—"
              : stats?.lastPaymentAt
                ? formatDashboardDate(stats.lastPaymentAt, format)
                : "No payments yet"}
          </p>
          <p className="mt-1 text-xs text-ink/50">Only confirmed payments count</p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink/55">
            Expiry
          </p>
          <p className="mt-2 text-sm font-semibold text-ink">
            {link.expiresAt ? formatDashboardDate(link.expiresAt, format) : "No expiry"}
          </p>
          <p className="mt-1 text-xs text-ink/50">
            Created {formatDashboardDate(link.createdAt, format)}
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-ink">Collected by currency</h2>
        <p className="mt-1 text-sm text-ink/60">
          Verified totals for this link, grouped per charge currency and never
          added together.
        </p>
        {statsError ? (
          <p className="mt-4 text-sm text-ink/55">
            {statsErrorMessage} Collected totals are unavailable right now.
          </p>
        ) : stats && stats.collected.length > 0 ? (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {stats.collected.map((total) => (
              <li
                key={total.currency}
                className="rounded-xl border border-line bg-ivory/40 p-4"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink/55">
                  {total.currency}
                </p>
                <p className="mt-1 text-lg font-semibold text-brand-text">
                  {formatMinorCurrency(total.amountMinor, total.currency, format)}
                </p>
                <p className="mt-1 text-xs text-ink/50">
                  {total.count} verified {total.count === 1 ? "payment" : "payments"}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-ink/55">
            No verified payments on this link yet. Collected totals appear here
            after a customer pays.
          </p>
        )}
      </section>
    </div>
  );

  const sharePanel = (
    <div className="space-y-5">
      <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#DFF3E4] fixed-light text-brand-text">
            <LinkIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="break-words text-base font-bold text-ink">{link.title}</h2>
            <p className="mt-0.5 break-all font-mono text-xs text-ink/55">
              {shareUrl ?? `/pay/${link.code}`}
            </p>
            {link.description ? (
              <p className="mt-1.5 text-sm text-ink/60">{link.description}</p>
            ) : null}
          </div>
        </div>
        {shareUrl ? (
          <div className="mt-5 space-y-5">
            <CopyButton
              value={shareUrl}
              label="Copy Link"
              copiedLabel="Link copied"
              variant="primary"
              className="h-12 w-full"
            />
            <ShareViaLinks url={shareUrl} title={link.title} />
          </div>
        ) : (
          <p className="mt-4 text-sm text-ink/60">
            The shareable URL is unavailable right now. Your link code is{" "}
            <span className="font-mono">{link.code}</span>.
          </p>
        )}
      </section>

      <p className="flex items-start gap-2 text-xs leading-5 text-ink/60">
        <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-text" />
        Share counts are not tracked by SHONAX — sharing happens on your device
        or in the app you choose, so no share totals are shown. Payment figures
        always come from verified payments on this link.
      </p>

      <Link
        href={ROUTES.dashboardPaymentLinks}
        className={buttonClasses("secondary", "md", "w-full")}
      >
        Done
      </Link>
    </div>
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href={ROUTES.dashboardPaymentLinks}
          aria-label="Back to payment links"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink transition-colors hover:text-brand-text"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <h1 className="min-w-0 flex-1 text-xl font-bold tracking-[-0.02em] text-ink">
          Link Details
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={paymentLinkEditRoute(link.id)}
            className={buttonClasses("secondary", "sm")}
          >
            Edit link
          </Link>
          {link.status === "active" ? (
            <form action={disablePaymentLinkAction}>
              <input type="hidden" name="id" value={link.id} />
              <input type="hidden" name="returnTo" value={`/dashboard/payment-links/${link.id}`} />
              <button type="submit" className={buttonClasses("secondary", "sm")}>
                Disable link
              </button>
            </form>
          ) : link.status === "disabled" ? (
            <form action={reopenPaymentLinkAction}>
              <input type="hidden" name="id" value={link.id} />
              <input type="hidden" name="returnTo" value={`/dashboard/payment-links/${link.id}`} />
              <button type="submit" className={buttonClasses("secondary", "sm")}>
                Reopen link
              </button>
            </form>
          ) : null}
        </div>
      </div>

      {pageError ? (
        <Notice tone="warning" title="Link could not be updated">
          {pageError === "expired" || pageError === "expiry"
            ? "This link has expired. Choose a new expiry date (or “Never expires”) below, then reopen it. No payment was changed."
            : pageError === "file"
              ? "That file could not be opened. It may belong to a different link or the secure link expired — try again."
              : "Please try again. No payment was changed."}
        </Notice>
      ) : null}

      {link.status === "expired" ? (
        <section className="rounded-2xl border border-accent/30 bg-accent/[0.06] p-5 sm:p-6">
          <h2 className="text-base font-semibold text-ink">This link has expired</h2>
          <p className="mt-1 text-sm text-ink/60">
            Set a new expiry date — or choose “Never expires” — before reopening.
            The backend re-checks the expiry on reopen.
          </p>
          <form action={reopenPaymentLinkAction} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <input type="hidden" name="id" value={link.id} />
            <input type="hidden" name="returnTo" value={`/dashboard/payment-links/${link.id}`} />
            <div className="min-w-0 flex-1">
              <label htmlFor="reopen-expires" className="text-xs font-medium text-ink/65">
                New expiry
              </label>
              <input
                id="reopen-expires"
                name="expiresAt"
                type="datetime-local"
                min={isoToDateTimeLocal(new Date().toISOString())}
                className="mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
              />
            </div>
            <label className="flex items-center gap-2 pb-2 text-sm text-ink/75">
              <input type="checkbox" name="neverExpires" value="true" className="h-4 w-4 rounded border-line text-brand-text" />
              Never expires
            </label>
            <button type="submit" className={buttonClasses("primary", "sm")}>
              Reopen link
            </button>
          </form>
        </section>
      ) : null}

      {justCreated ? (
        <section className="rounded-3xl border border-line bg-white p-6 text-center shadow-[0_18px_40px_-38px_rgba(16,61,50,0.45)] sm:p-8">
          <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#1F9D55] text-on-brand">
            <CheckIcon className="h-10 w-10" />
          </span>
          <h2 className="mt-4 text-xl font-bold tracking-[-0.02em] text-ink">
            Link Created Successfully!
          </h2>
          <p className="mt-1 text-sm text-ink/60">
            Your payment link is ready to use.
          </p>
          {shareUrl ? (
            <>
              <div className="mx-auto mt-5 flex max-w-md items-center gap-2 rounded-full bg-[#E3F4E8] fixed-light px-4 py-3">
                <span className="min-w-0 flex-1 truncate text-left font-mono text-xs text-ink/75">
                  {shareUrl}
                </span>
                <CopyButton
                  value={shareUrl}
                  label="Copy link"
                  copiedLabel="Link copied"
                  iconOnly
                  variant="ghost"
                />
              </div>
              <div className="mx-auto mt-5 grid max-w-md gap-3 sm:grid-cols-2">
                <ShareButton
                  url={shareUrl}
                  title={link.title}
                  text="Pay securely through SHONAX:"
                  label="Share Link"
                  variant="primary"
                  className="w-full [&>button]:h-11 [&>button]:w-full"
                />
                <a
                  href="#link-details"
                  className={buttonClasses("secondary", "md", "w-full")}
                >
                  View Link Details
                </a>
              </div>
            </>
          ) : null}
        </section>
      ) : null}

      <section
        id="link-details"
        className="scroll-mt-24 rounded-3xl border border-line bg-white p-5 shadow-[0_18px_40px_-38px_rgba(16,61,50,0.45)] sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#DFF3E4] fixed-light text-brand-text">
            <LinkIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="min-w-0 break-words text-lg font-bold text-ink">
                {link.title}
              </h2>
              <Badge
                tone={
                  link.status === "active"
                    ? "neutral"
                    : link.status === "expired"
                      ? "accent"
                      : "muted"
                }
              >
                {paymentLinkStatusLabel(link.status)}
              </Badge>
            </div>
            <p className="mt-0.5 break-all font-mono text-xs text-ink/55">
              {shareUrl ?? `/pay/${link.code}`}
            </p>
            {link.description ? (
              <p className="mt-2 text-sm leading-6 text-ink/60">
                {link.description}
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-6 flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink/55">
              Total Generated
            </p>
            <p className="mt-1 break-words text-3xl font-bold tracking-[-0.02em] text-ink tabular-nums">
              {statsError
                ? "—"
                : formatMinorCurrency(
                    primaryTotal?.amountMinor ?? 0,
                    primaryTotal?.currency ?? link.currency,
                    format,
                  )}
            </p>
            <p className="mt-1 text-xs text-ink/55">
              {statsError ? (
                "—"
              ) : (
                <>
                  {stats?.successfulPayments ?? 0}{" "}
                  {(stats?.successfulPayments ?? 0) === 1 ? "payment" : "payments"}
                  {otherTotals.length > 0
                    ? ` · ${otherTotals
                        .map((total) =>
                          formatMinorCurrency(total.amountMinor, total.currency, format),
                        )
                        .join(" · ")} in other currencies`
                    : ""}
                </>
              )}
            </p>
          </div>
          {dayBuckets.length > 0 ? (
            <div
              aria-hidden="true"
              className="flex h-14 shrink-0 items-end gap-1.5"
            >
              {dayBuckets.map((bucket) => (
                <span
                  key={bucket.date}
                  title={`${bucket.date}: ${bucket.count} verified ${
                    bucket.count === 1 ? "payment" : "payments"
                  }`}
                  className="w-3 rounded-t-md bg-[#57C785]"
                  style={{
                    height: `${Math.max(14, (bucket.count / maxDayCount) * 100)}%`,
                  }}
                />
              ))}
            </div>
          ) : null}
        </div>

        {shareUrl ? (
          <div className="mt-5 grid grid-cols-2 gap-3">
            <CopyButton
              value={shareUrl}
              label="Copy Link"
              copiedLabel="Link copied"
              variant="secondary"
              className="h-11 w-full"
            />
            <ShareButton
              url={shareUrl}
              title={link.title}
              text="Pay securely through SHONAX:"
              label="Share Link"
              variant="primary"
              className="w-full [&>button]:h-11 [&>button]:w-full"
            />
          </div>
        ) : null}
      </section>

      <LinkDetailTabs
        payments={paymentsPanel}
        summary={summaryPanel}
        share={sharePanel}
      />

      <section className="overflow-hidden rounded-2xl border border-line bg-white">
        <div className="border-b border-line p-5 sm:p-6">
          <h2 className="text-base font-semibold text-ink">Customer information submitted</h2>
          <p className="mt-1 text-sm text-ink/60">
            Answers are saved exactly as submitted, including pending and failed
            checkouts. Editing the form later never rewrites these records.
          </p>
        </div>
        {!submissionsResult.ok ? (
          <p className="p-6 text-sm text-ink/55">{submissionsResult.message}</p>
        ) : submissions.length === 0 ? (
          <p className="p-6 text-sm text-ink/55">No checkout submissions yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {submissions.map((submission) => (
              <li key={submission.id} className="p-5 sm:p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-ink">
                    {submission.customerName ?? "Guest customer"}
                  </p>
                  {submission.paymentStatus ? (
                    <Badge tone={statusTone(submission.paymentStatus)}>
                      {paymentStatusLabel(submission.paymentStatus)}
                    </Badge>
                  ) : (
                    <Badge tone="muted">Submission saved</Badge>
                  )}
                  <span className="text-xs text-ink/50">
                    {formatDashboardDate(submission.createdAt, format)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink/55">
                  {submission.customerEmail ?? submission.customerPhone ?? ""}
                  {submission.paymentReference ? ` · ${submission.paymentReference}` : ""}
                  {submission.amountMinor !== null && submission.currency
                    ? ` · ${formatMinorCurrency(submission.amountMinor, submission.currency, format)}`
                    : ""}
                </p>
                {submission.answers.length > 0 ? (
                  <dl className="mt-3 space-y-1.5">
                    {submission.answers.map((answer) => {
                      const file =
                        submission.files.find((entry) => entry.fieldId === answer.fieldId) ??
                        submission.files.find((entry) => entry.id === answer.value);
                      const displayValue = Array.isArray(answer.value)
                        ? answer.value.join(", ")
                        : answer.value ?? "—";
                      return (
                        <div key={answer.fieldId} className="text-sm text-ink/65">
                          <dt className="inline font-medium text-ink/75">{answer.label}: </dt>
                          <dd className="inline">
                            {answer.type === "file"
                              ? file
                                ? `${file.originalName} (${file.contentType}, ${formatFileSize(file.sizeBytes)})`
                                : "File submitted"
                              : displayValue || "—"}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                ) : null}
                {submission.files.length > 0 ? (
                  <ul className="mt-3 space-y-2">
                    {submission.files.map((file) => (
                      <li
                        key={file.id}
                        className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-ivory/40 px-3 py-2 text-xs text-ink/65"
                      >
                        <span className="min-w-0 flex-1 break-all">
                          <span className="font-medium text-ink">{file.originalName}</span>{" "}
                          · {file.contentType} · {formatFileSize(file.sizeBytes)}
                        </span>
                        <a
                          href={`/dashboard/payment-links/${link.id}/files/${file.id}/download`}
                          className={buttonClasses("secondary", "sm")}
                        >
                          View / Download
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-ink">Audit trail</h2>
        <p className="mt-1 text-sm text-ink/60">
          Changes to this link are recorded server-side.
        </p>
        {auditResult.ok ? (
          audit.length === 0 ? (
            <p className="mt-4 text-sm text-ink/55">No audit entries yet.</p>
          ) : (
            <ol className="mt-4 space-y-3">
              {audit.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-col gap-1 rounded-xl border border-line bg-ivory/30 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-medium text-ink">
                      {auditLabel(entry.action)}
                    </p>
                    <p className="text-xs text-ink/50">
                      {entry.actorRole} · {entry.actorId ? "account action" : "system"}
                    </p>
                  </div>
                  <p className="text-xs text-ink/50">
                    {formatDashboardDate(entry.createdAt, format)}
                  </p>
                </li>
              ))}
            </ol>
          )
        ) : (
          <p className="mt-4 text-sm text-ink/55">{auditResult.message}</p>
        )}
      </section>

      <div>
        <Link
          href={ROUTES.dashboardPaymentLinks}
          className={buttonClasses("secondary", "sm")}
        >
          Back to payment links
        </Link>
      </div>
    </div>
  );
}
