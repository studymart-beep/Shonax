import type { Metadata } from "next";
import Link from "next/link";
import { disablePaymentLinkAction } from "@/app/actions/payment-links";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { buttonClasses } from "@/components/ui/button";
import { Badge, Notice } from "@/components/ui/feedback";
import { LinkIcon, PlusIcon } from "@/components/ui/icons";
import { listPaymentLinks } from "@/lib/api/resources";
import { formatDashboardDate, formatMinorCurrency } from "@/lib/dashboard/format";
import { ROUTES } from "@/lib/routes";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Payment Links",
  description: "Manage your SHONAX collection links.",
  robots: { index: false, follow: false },
};

function statusTone(status: "active" | "disabled" | "expired") {
  if (status === "active") return "neutral" as const;
  if (status === "expired") return "accent" as const;
  return "muted" as const;
}

export default async function PaymentLinksPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireVerifiedUser();
  const [result, params] = await Promise.all([
    listPaymentLinks({ limit: 100 }),
    searchParams,
  ]);

  const links = result.ok ? result.data : [];
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Payment Links"
        description="Manage the links you share with customers to collect payments."
        breadcrumbs={[{ label: "Payment Links" }]}
        badge={
          result.ok ? (
            <Badge tone="neutral">{links.length} links</Badge>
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
            No payment links yet
          </h2>
          <p className="mt-2 max-w-md text-sm leading-7 text-ink/60">
            Create your first link to start collecting payments. No placeholder
            links are generated.
          </p>
          <Link
            href={ROUTES.dashboardPaymentLinksNew}
            className={buttonClasses("primary", "sm", "mt-5")}
          >
            <PlusIcon className="h-4 w-4" />
            Create payment link
          </Link>
        </section>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-white">
          <ul className="divide-y divide-line">
            {links.map((link) => {
              const shareUrl = siteUrl
                ? `${siteUrl}/pay/${encodeURIComponent(link.code)}`
                : null;

              return (
                <li key={link.id} className="p-5 sm:p-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={statusTone(link.status)}>{link.status}</Badge>
                        <span className="font-mono text-[11px] text-ink/55">
                          {link.code}
                        </span>
                      </div>
                      <h2 className="mt-2 break-words text-base font-semibold text-ink">
                        {link.title}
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
                      {shareUrl ? (
                        <p className="mt-3 break-all text-[11px] text-ink/55">
                          Share link:{" "}
                          <span className="font-mono text-ink/75">{shareUrl}</span>
                        </p>
                      ) : null}
                    </div>

                    {link.status === "active" ? (
                      <form action={disablePaymentLinkAction} className="shrink-0">
                        <input type="hidden" name="id" value={link.id} />
                        <button
                          type="submit"
                          className={buttonClasses("secondary", "sm")}
                        >
                          Disable link
                        </button>
                      </form>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {result.ok && links.length > 0 ? (
        <Notice tone="info" title="Checkout readiness">
          Links are stored now. Collecting funds requires a configured payment
          provider on the shared backend. A payment is only marked successful
          after verified provider confirmation.
        </Notice>
      ) : null}
    </div>
  );
}
