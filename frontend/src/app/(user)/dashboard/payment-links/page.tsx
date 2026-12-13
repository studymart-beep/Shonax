import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { LinksTip } from "@/components/dashboard/links-tip";
import { LinkActionsMenu } from "@/components/dashboard/link-actions-menu";
import { buttonClasses } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { ShareButton } from "@/components/ui/share-button";
import { Badge, Notice } from "@/components/ui/feedback";
import { ArrowRightIcon, LinkIcon, PlusIcon } from "@/components/ui/icons";
import { listPaymentLinks } from "@/lib/api/resources";
import {
  formatDashboardDate,
  formatMinorCurrency,
  formatRelativeDate,
} from "@/lib/dashboard/format";
import { getDisplayFormat } from "@/lib/dashboard/preferences";
import { buildPaymentLinkUrl } from "@/lib/payments/links";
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

type LinkFilter = "" | "active" | "inactive";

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

function filterHref(filter: LinkFilter, q: string): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (filter) params.set("status", filter);
  const suffix = params.toString();
  return suffix
    ? `${ROUTES.dashboardPaymentLinks}?${suffix}`
    : ROUTES.dashboardPaymentLinks;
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

const FILTERS: { id: LinkFilter; label: string }[] = [
  { id: "", label: "All Links" },
  { id: "active", label: "Active" },
  { id: "inactive", label: "Inactive" },
];

export default async function PaymentLinksPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; q?: string; status?: string; page?: string }>;
}) {
  await requireVerifiedUser();
  const format = await getDisplayFormat();
  const params = await searchParams;
  const q = (params.q ?? "").trim().slice(0, 100);
  const filter: LinkFilter =
    params.status === "active"
      ? "active"
      : params.status === "inactive" || params.status === "disabled" || params.status === "expired"
        ? "inactive"
        : "";
  // The API understands `inactive` (disabled + expired) directly, so expired
  // links are not hidden from the Inactive pill.
  const apiStatus =
    filter === "inactive"
      ? "inactive"
      : filter === "active"
        ? "active"
        : undefined;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const result = await listPaymentLinks({
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
    search: q || undefined,
    status: apiStatus,
  });

  const links = result.ok ? result.data : [];
  const total = result.ok ? (result.pagination?.total ?? links.length) : links.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const siteUrl = getConfiguredSiteUrl() ?? siteUrlFromHeaders(await headers());
  const filtered = Boolean(q || filter);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3.5">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#DFF3E4] fixed-light text-brand-text">
          <LinkIcon className="h-7 w-7" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-ink">
            Payment Links
          </h1>
          <p className="mt-0.5 text-sm text-ink/60">
            Create and manage your payment links.
          </p>
        </div>
        {result.ok ? (
          <Badge tone="neutral" className="hidden sm:inline-flex">
            {total} links
          </Badge>
        ) : null}
      </div>

      <Link
        href={ROUTES.dashboardPaymentLinksNew}
        className={buttonClasses("primary", "lg", "w-full text-base sm:w-auto sm:min-w-72")}
      >
        <PlusIcon className="h-5 w-5" />
        Create Payment Link
        <ArrowRightIcon className="h-4 w-4" />
      </Link>

      <LinksTip />

      {params.error ? (
        <Notice tone="warning" title="Link not updated">
          We could not update that payment link. Nothing was changed. Please try
          again.
        </Notice>
      ) : null}

      <div className="flex flex-col gap-3">
        <div
          role="group"
          aria-label="Filter payment links by status"
          className="flex gap-2 overflow-x-auto pb-0.5"
        >
          {FILTERS.map((option) => {
            const active = filter === option.id;
            return (
              <Link
                key={option.label}
                href={filterHref(option.id, q)}
                aria-current={active ? "true" : undefined}
                className={`inline-flex h-10 shrink-0 items-center rounded-full px-5 text-sm font-semibold transition-colors ${
                  active
                    ? "bg-brand text-on-brand"
                    : "bg-ink/5 text-ink/65 hover:bg-brand-soft hover:text-brand-text"
                }`}
              >
                {option.label}
              </Link>
            );
          })}
        </div>

        <form method="get" className="flex gap-2">
          {filter ? <input type="hidden" name="status" value={filter} /> : null}
          <label htmlFor="link-search" className="sr-only">
            Search payment links
          </label>
          <input
            id="link-search"
            name="q"
            defaultValue={q}
            maxLength={100}
            placeholder="Search by title, code or description"
            className="h-10 min-w-0 flex-1 rounded-full border border-line bg-white px-4 text-sm text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
          />
          <button type="submit" className={buttonClasses("secondary", "sm", "h-10 shrink-0")}>
            Search
          </button>
          {filtered ? (
            <Link
              href={ROUTES.dashboardPaymentLinks}
              className={buttonClasses("ghost", "sm", "h-10 shrink-0")}
            >
              Clear
            </Link>
          ) : null}
        </form>
      </div>

      {!result.ok ? (
        <Notice tone="warning" title="Payment links are unavailable">
          {result.reason === "not_configured"
            ? "The shared payment API is not configured for this deployment yet."
            : result.message}{" "}
          No example links are displayed.
        </Notice>
      ) : links.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-white px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-text">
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
        <ul className="space-y-3">
          {links.map((link) => {
            const shareUrl = buildPaymentLinkUrl(siteUrl, link.code);
            const collected = link.stats.collected;

            return (
              <li
                key={link.id}
                className="rounded-2xl border border-line bg-white p-4 shadow-[0_18px_40px_-38px_rgba(16,61,50,0.45)] sm:p-5"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#DFF3E4] fixed-light text-brand-text">
                    <LinkIcon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words text-base font-bold leading-snug text-ink">
                      <Link
                        href={paymentLinkDetailRoute(link.id)}
                        className="hover:text-brand-text"
                      >
                        {link.title}
                      </Link>
                    </h2>
                    <p className="mt-0.5 text-xs text-ink/55">
                      {formatMinorCurrency(link.amountMinor, link.currency, format)}
                      {" · Created "}
                      {formatRelativeDate(link.createdAt, new Date(), format)}
                    </p>
                    {link.description ? (
                      <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-ink/60">
                        {link.description}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {statusPill(link.status)}
                    <LinkActionsMenu
                      linkId={link.id}
                      title={link.title}
                      detailHref={paymentLinkDetailRoute(link.id)}
                      editHref={paymentLinkEditRoute(link.id)}
                      canDisable={link.status === "active"}
                    />
                  </div>
                </div>

                <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink/55">
                  <span>
                    <span className="font-semibold text-brand-text">
                      {link.stats.successfulPayments}
                    </span>{" "}
                    paid
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{link.stats.pendingPayments} pending</span>
                  <span aria-hidden="true">·</span>
                  <span>{link.stats.failedPayments} failed</span>
                  {collected.length > 0
                    ? collected.map((total) => (
                        <span
                          key={total.currency}
                          className="rounded-full bg-brand/5 px-2 py-0.5 font-semibold text-brand-text"
                        >
                          {formatMinorCurrency(total.amountMinor, total.currency, format)}{" "}
                          collected
                        </span>
                      ))
                    : null}
                  {link.expiresAt ? (
                    <span>Expires {formatDashboardDate(link.expiresAt, format)}</span>
                  ) : null}
                </p>

                {shareUrl ? (
                  <div className="mt-3 flex items-center gap-1.5 rounded-xl bg-ivory/80 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink/65">
                      {shareUrl}
                    </span>
                    <CopyButton
                      value={shareUrl}
                      label="Copy link"
                      copiedLabel="Link copied"
                      iconOnly
                      variant="ghost"
                    />
                    <ShareButton
                      url={shareUrl}
                      title={link.title}
                      text="Pay securely through SHONAX:"
                      label="Share link"
                      iconOnly
                      variant="ghost"
                    />
                  </div>
                ) : (
                  <p className="mt-3 text-[11px] text-ink/50">
                    Link code: <span className="font-mono">{link.code}</span>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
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
                href={pageHref(page - 1, q, filter)}
                className={buttonClasses("secondary", "sm")}
              >
                Previous
              </Link>
            ) : null}
            {page < totalPages ? (
              <Link
                href={pageHref(page + 1, q, filter)}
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
