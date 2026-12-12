import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { disablePaymentLinkAction } from "@/app/actions/payment-links";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { buttonClasses } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { ShareButton } from "@/components/ui/share-button";
import { Badge, Notice } from "@/components/ui/feedback";
import { LinkIcon, PlusIcon } from "@/components/ui/icons";
import { listPaymentLinks } from "@/lib/api/resources";
import { formatDashboardDate, formatMinorCurrency } from "@/lib/dashboard/format";
import { buildPaymentLinkUrl, paymentLinkStatusLabel } from "@/lib/payments/links";
import { getConfiguredSiteUrl, siteUrlFromHeaders } from "@/lib/site-url";
import {
  ROUTES,
  paymentLinkDetailRoute,
  paymentLinkEditRoute,
} from "@/lib/routes";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Payment Links",
  description: "Manage your SHONAX collection links.",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 12;

function statusTone(status: "active" | "disabled" | "expired") {
  if (status === "active") return "neutral" as const;
  if (status === "expired") return "accent" as const;
  return "muted" as const;
}

function pageHref(page: number, q: string, status: string): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status) params.set("status", status);
  if (page > 1) params.set("page", String(page));
  const suffix = params.toString();
  return suffix
    ? `${ROUTES.dashboardPaymentLinks}?${suffix}`
    : ROUTES.dashboardPaymentLinks;
}

export default async function PaymentLinksPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; q?: string; status?: string; page?: string }>;
}) {
  await requireVerifiedUser();
  const params = await searchParams;
  const q = (params.q ?? "").trim().slice(0, 100);
  const status = ["active", "disabled", "expired"].includes(params.status ?? "")
    ? params.status!
    : "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const result = await listPaymentLinks({
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
    search: q || undefined,
    status: status || undefined,
  });

  const links = result.ok ? result.data : [];
  const total = result.ok ? (result.pagination?.total ?? links.length) : links.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const siteUrl = getConfiguredSiteUrl() ?? siteUrlFromHeaders(await headers());
  const filtered = Boolean(q || status);

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Payment Links"
        description="Manage the links you share with customers to collect payments."
        breadcrumbs={[{ label: "Payment Links" }]}
        badge={
          result.ok ? (
            <Badge tone="neutral">{total} links</Badge>
          ) : (
            <Badge tone="accent">Unavailable</Badge>
          )
        }
        actions={
          <Link
            href={ROUTES.dashboardPaymentLinksNew}
            className={buttonClasses("primary", "sm")}
          >
            <PlusIcon className="h-4 w-4" />
            New link
          </Link>
        }
      />

      {params.error ? (
        <Notice tone="warning" title="Link not updated">
          We could not update that payment link. Nothing was changed. Please try
          again.
        </Notice>
      ) : null}

      <form
        method="get"
        className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 sm:flex-row sm:items-end"
      >
        <div className="min-w-0 flex-1">
          <label htmlFor="link-search" className="text-xs font-medium text-ink/65">
            Search
          </label>
          <input
            id="link-search"
            name="q"
            defaultValue={q}
            maxLength={100}
            placeholder="Title, code or description"
            className="mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
          />
        </div>
        <div className="sm:w-44">
          <label htmlFor="link-status" className="text-xs font-medium text-ink/65">
            Status
          </label>
          <select
            id="link-status"
            name="status"
            defaultValue={status}
            className="mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
            <option value="expired">Expired</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button type="submit" className={buttonClasses("primary", "sm")}>
            Filter
          </button>
          {filtered ? (
            <Link
              href={ROUTES.dashboardPaymentLinks}
              className={buttonClasses("ghost", "sm")}
            >
              Clear
            </Link>
          ) : null}
        </div>
      </form>

      {!result.ok ? (
        <Notice tone="warning" title="Payment links are unavailable">
          {result.reason === "not_configured"
            ? "The shared payment API is not configured for this deployment yet."
            : result.message}{" "}
          No example links are displayed.
        </Notice>
      ) : links.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-white px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
            <LinkIcon className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-ink">
            {filtered ? "No links match this filter" : "No payment links yet"}
          </h2>
          <p className="mt-2 max-w-md text-sm leading-7 text-ink/60">
            {filtered
              ? "Try a different search term or status."
              : "Create your first link to start collecting payments. No placeholder links are generated."}
          </p>
          {!filtered ? (
            <Link
              href={ROUTES.dashboardPaymentLinksNew}
              className={buttonClasses("primary", "sm", "mt-5")}
            >
              <PlusIcon className="h-4 w-4" />
              Create payment link
            </Link>
          ) : null}
        </section>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-white">
          <ul className="divide-y divide-line">
            {links.map((link) => {
              const shareUrl = buildPaymentLinkUrl(siteUrl, link.code);
              const collected = link.stats.collected;

              return (
                <li key={link.id} className="p-5 sm:p-6">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={statusTone(link.status)}>
                          {paymentLinkStatusLabel(link.status)}
                        </Badge>
                        <span className="font-mono text-[11px] text-ink/55">
                          {link.code}
                        </span>
                      </div>
                      <h2 className="mt-2 break-words text-base font-semibold text-ink">
                        <Link
                          href={paymentLinkDetailRoute(link.id)}
                          className="hover:text-brand"
                        >
                          {link.title}
                        </Link>
                      </h2>
                      {link.description ? (
                        <p className="mt-1 max-w-2xl text-sm leading-6 text-ink/60">
                          {link.description}
                        </p>
                      ) : null}
                      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-xs text-ink/60">
                        <div className="flex gap-1.5">
                          <dt>Amount</dt>
                          <dd className="font-semibold text-brand">
                            {formatMinorCurrency(link.amountMinor, link.currency)}
                          </dd>
                        </div>
                        <div className="flex gap-1.5">
                          <dt>Created</dt>
                          <dd>{formatDashboardDate(link.createdAt)}</dd>
                        </div>
                        {link.expiresAt ? (
                          <div className="flex gap-1.5">
                            <dt>Expires</dt>
                            <dd>{formatDashboardDate(link.expiresAt)}</dd>
                          </div>
                        ) : null}
                      </dl>

                      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                        <Badge tone="neutral">
                          {link.stats.successfulPayments} paid
                        </Badge>
                        <Badge tone="muted">
                          {link.stats.pendingPayments} pending
                        </Badge>
                        <Badge tone="muted">
                          {link.stats.failedPayments} failed
                        </Badge>
                        {collected.length > 0 ? (
                          collected.map((total) => (
                            <span
                              key={total.currency}
                              className="rounded-full bg-brand/5 px-2 py-0.5 font-semibold text-brand"
                            >
                              {formatMinorCurrency(total.amountMinor, total.currency)} collected
                            </span>
                          ))
                        ) : (
                          <span className="text-ink/45">Nothing collected yet</span>
                        )}
                      </div>

                      {shareUrl ? (
                        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-ivory/70 px-3 py-2">
                          <span className="min-w-0 break-all font-mono text-[11px] text-ink/65">
                            {shareUrl}
                          </span>
                          <span className="ml-auto flex shrink-0 items-start gap-1">
                            <CopyButton value={shareUrl} label="Copy link" copiedLabel="Link copied" iconOnly />
                            <ShareButton
                              url={shareUrl}
                              title={link.title}
                              text="Pay securely through SHONAX:"
                              label="Share link"
                              iconOnly
                            />
                          </span>
                        </div>
                      ) : (
                        <p className="mt-3 text-[11px] text-ink/50">
                          Link code: <span className="font-mono">{link.code}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Link
                        href={paymentLinkDetailRoute(link.id)}
                        className={buttonClasses("secondary", "sm")}
                      >
                        Details
                      </Link>
                      <Link
                        href={paymentLinkEditRoute(link.id)}
                        className={buttonClasses("ghost", "sm")}
                      >
                        Edit
                      </Link>
                      {link.status === "active" ? (
                        <form action={disablePaymentLinkAction}>
                          <input type="hidden" name="id" value={link.id} />
                          <button
                            type="submit"
                            className={buttonClasses("secondary", "sm")}
                          >
                            Disable
                          </button>
                        </form>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {result.ok && totalPages > 1 ? (
        <nav
          aria-label="Payment link pages"
          className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-xs text-ink/60"
        >
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            {page > 1 ? (
              <Link
                href={pageHref(page - 1, q, status)}
                className={buttonClasses("secondary", "sm")}
              >
                Previous
              </Link>
            ) : null}
            {page < totalPages ? (
              <Link
                href={pageHref(page + 1, q, status)}
                className={buttonClasses("secondary", "sm")}
              >
                Next
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}

      {result.ok && links.length > 0 ? (
        <Notice tone="info" title="Checkout readiness">
          Guest checkout runs through Paystack. Only payments the provider
          verifies are counted as successful.
        </Notice>
      ) : null}
    </div>
  );
}
