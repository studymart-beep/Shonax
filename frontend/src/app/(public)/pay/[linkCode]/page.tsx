import type { Metadata } from "next";
import Link from "next/link";
import type { CurrencyCatalog, PublicPaymentLink } from "@shonax/backend/contracts";
import {
  getPublicCurrencyCatalog,
  getPublicPaymentLink,
} from "@/lib/api/resources";
import { ROUTES } from "@/lib/routes";
import { PoweredByRoyce, ShonaxLogo } from "@/components/brand/logo";
import { GuestCheckoutForm } from "@/components/payments/guest-checkout-form";
import { Badge, Notice } from "@/components/ui/feedback";
import { ClockIcon, LockIcon, ShieldCheckIcon } from "@/components/ui/icons";
import { formatMinorCurrency } from "@/lib/dashboard/format";
import { chargeCurrencies } from "@/lib/payments/checkout";

type PageProps = {
  params: Promise<{ linkCode: string }>;
};

/**
 * Render on demand because payment-link availability comes from the backend.
 */
export const instant = false;

export const metadata: Metadata = {
  title: "Pay securely",
  description:
    "Complete a SHONAX payment link checkout. No SHONAX account or registration is required.",
  robots: { index: false, follow: false },
};

function unavailableMessage(
  link: PublicPaymentLink,
  catalog: CurrencyCatalog | null,
): string {
  if (link.status !== "active") {
    return "This payment link is not active, so it cannot accept payments right now. No amount has been charged.";
  }
  if (link.expiresAt && new Date(link.expiresAt).getTime() <= Date.now()) {
    return "This payment link has expired and is no longer accepting payments. No amount has been charged.";
  }
  if (!link.providerConfigured) {
    return "Online payments are not available right now. No amount has been charged.";
  }
  const payoutReady = (link as { payoutReady?: boolean }).payoutReady;
  if (payoutReady === false) {
    return "This merchant has not connected a payout account yet, so this payment cannot be received. No amount has been charged.";
  }
  if (!catalog) {
    return "The secure checkout could not load supported currencies. No amount has been charged. Please refresh and try again.";
  }
  if (chargeCurrencies(catalog).length === 0) {
    return "No payment currency is available for this link right now, so checkout cannot start. No amount has been charged.";
  }
  return "Secure checkout is not available right now. No amount has been charged.";
}

export default async function GuestPaymentPage({ params }: PageProps) {
  const { linkCode } = await params;
  const [linkResult, catalogResult] = await Promise.all([
    getPublicPaymentLink(linkCode),
    getPublicCurrencyCatalog(),
  ]);
  const reference = linkCode;

  if (!linkResult.ok) {
    const notFound = linkResult.reason === "not_found";
    return (
      <div className="bg-ivory">
        <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
          <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <Link href={ROUTES.home} aria-label="SHONAX home" className="inline-flex rounded-md">
                <ShonaxLogo />
              </Link>
              <p className="mt-4 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/65">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                Secure payment
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-brand-text sm:text-4xl">
                Complete your payment.
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-ink/70 sm:text-base">
                Pay securely through SHONAX. No SHONAX account, login, or
                registration is required.
              </p>
            </div>
            <Badge tone="neutral">Guest checkout</Badge>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="rounded-3xl border border-line bg-white p-6 sm:p-8">
              <Badge tone="muted">Payment link</Badge>
              <h2 className="mt-4 text-2xl font-semibold tracking-[-0.02em] text-brand-text">
                {notFound ? "Payment link not found" : "Payment link unavailable"}
              </h2>
              <p className="mt-3 text-sm leading-7 text-ink/70">
                {notFound
                  ? "This payment link does not exist, or it has been removed. Check the link you were given and try again."
                  : linkResult.message}
              </p>
              <Notice tone="warning" title="No payment can be processed" className="mt-6">
                SHONAX does not confirm payments without verified backend and
                secure payment confirmation. No amount has been charged.
              </Notice>
              <div className="mt-6 rounded-2xl border border-line bg-ivory/60 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/65">
                  Payment reference
                </p>
                <p className="mt-2 break-all font-mono text-sm text-ink">
                  {reference}
                </p>
              </div>
            </div>

            <div className="rounded-3xl border border-line bg-white p-6 sm:p-8">
              <h3 className="text-base font-semibold text-ink">Payment summary</h3>
              <div className="mt-5 space-y-4 border-t border-line pt-5 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-ink/65">Amount</span>
                  <span className="font-medium text-ink">Unavailable</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-ink/65">Currency</span>
                  <span className="font-medium text-ink">Unavailable</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-ink/65">Status</span>
                  <Badge tone="muted">Not loaded</Badge>
                </div>
              </div>
              <div className="mt-6 rounded-2xl bg-brand-soft/60 p-4 text-sm leading-7 text-ink/70">
                <div className="flex items-start gap-3">
                  <ShieldCheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-brand-text" />
                  <p>
                    When this link is active, you’ll see the business name,
                    amount, and payment details here before paying.
                  </p>
                </div>
              </div>
              <div className="mt-6 border-t border-line pt-5">
                <PoweredByRoyce />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const link = linkResult.data;
  const catalog = catalogResult.ok ? catalogResult.data : null;
  const checkoutAvailable =
    link.checkoutAvailable && Boolean(catalog) && chargeCurrencies(catalog!).length > 0;

  return (
    <div className="bg-ivory">
      <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link href={ROUTES.home} aria-label="SHONAX home" className="inline-flex rounded-md">
              <ShonaxLogo />
            </Link>
            <p className="mt-4 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/65">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              Secure payment
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-brand-text sm:text-4xl">
              Complete your payment.
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-ink/70 sm:text-base">
              Pay securely through SHONAX. No SHONAX account, login, or
              registration is required.
            </p>
          </div>
          <Badge tone="neutral">Guest checkout</Badge>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-3xl border border-line bg-white p-6 sm:p-8">
            {link.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={link.imageUrl}
                alt=""
                className="mb-5 h-44 w-full rounded-2xl object-cover"
              />
            ) : null}
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="break-words text-xs font-semibold uppercase tracking-[0.14em] text-ink/65">
                  {link.businessName}
                </p>
                <h2 className="mt-2 break-words text-2xl font-semibold tracking-[-0.02em] text-brand-text">
                  {link.title}
                </h2>
                {link.description ? (
                  <p className="mt-3 text-sm leading-7 text-ink/70">
                    {link.description}
                  </p>
                ) : null}
              </div>
              <Badge tone={link.status === "active" ? "neutral" : "muted"}>
                {link.status === "active" ? "Active link" : "Unavailable"}
              </Badge>
            </div>

            {checkoutAvailable ? (
              <>
                <Notice tone="info" title="Secure checkout" className="mt-6">
                  You’ll continue to a secure payment page to complete
                  payment. SHONAX confirms your payment once it has been
                  verified.
                </Notice>
                <GuestCheckoutForm
                  linkCode={link.code}
                  catalog={catalog!}
                  baseAmountMinor={link.amountMinor}
                  baseCurrency={link.currency}
                  collectName={link.collectName}
                  collectPhone={link.collectPhone}
                  customFields={link.customFields}
                />
              </>
            ) : (
              <div className="mt-6">
                <GuestCheckoutForm
                  linkCode={link.code}
                  catalog={catalog}
                  baseAmountMinor={link.amountMinor}
                  baseCurrency={link.currency}
                  collectName={link.collectName}
                  collectPhone={link.collectPhone}
                  customFields={link.customFields}
                  checkoutAvailable={false}
                  providerMessage={unavailableMessage(link, catalog)}
                />
              </div>
            )}
          </div>

          <div className="space-y-6">
            <div className="rounded-3xl border border-line bg-white p-6 sm:p-8">
              <h3 className="text-base font-semibold text-ink">Payment summary</h3>
              <div className="mt-5 space-y-4 border-t border-line pt-5 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <span className="shrink-0 text-ink/65">Payment for</span>
                  <span className="min-w-0 break-words text-right font-medium text-ink">{link.title}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="shrink-0 text-ink/65">Listed amount</span>
                  <span className="min-w-0 text-right text-lg font-semibold text-brand-text">
                    {formatMinorCurrency(link.amountMinor, link.currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="shrink-0 text-ink/65">Pricing currency</span>
                  <span className="font-medium text-ink">{link.currency}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="shrink-0 text-ink/65">Reference</span>
                  <span className="min-w-0 break-all text-right font-mono text-xs text-ink">{reference}</span>
                </div>
              </div>
              <div className="mt-6 rounded-2xl bg-ivory p-4">
                <div className="flex items-start gap-3">
                  <LockIcon className="mt-0.5 h-5 w-5 shrink-0 text-brand-text" />
                  <div>
                    <p className="text-sm font-medium text-ink">Secure payment information</p>
                    <p className="mt-1 text-xs leading-6 text-ink/65">
                      Card details are entered on the secure payment page.
                      SHONAX never stores your card details.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-line bg-white p-6">
              <div className="flex items-start gap-3">
                <ClockIcon className="mt-0.5 h-5 w-5 shrink-0 text-brand-text" />
                <div>
                  <p className="text-sm font-semibold text-ink">Exchange rates</p>
                  <p className="mt-1 text-xs leading-6 text-ink/65">
                    Foreign-currency amounts use a daily reference rate from the
                    payment backend. The rate is locked for a short window before
                    you continue. It is not a live interbank rate.
                  </p>
                </div>
              </div>
              <div className="mt-5 border-t border-line pt-5">
                <PoweredByRoyce />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
