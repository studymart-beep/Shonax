import type { Metadata } from "next";
import type { CurrencyCatalog, PublicPaymentLink } from "@shonax/backend/contracts";
import {
  getPublicCurrencyCatalog,
  getPublicPaymentLink,
} from "@/lib/api/resources";
import { PoweredByRoyce } from "@/components/brand/logo";
import { GuestCheckoutForm } from "@/components/payments/guest-checkout-form";
import { Badge } from "@/components/ui/feedback";
import {
  BoltIcon,
  ClockIcon,
  LockIcon,
  ReceiptIcon,
  ShieldCheckIcon,
} from "@/components/ui/icons";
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
  if (!catalog) {
    return "The secure checkout could not load supported currencies. No amount has been charged. Please refresh and try again.";
  }
  if (chargeCurrencies(catalog).length === 0) {
    return "No payment currency is available for this link right now, so checkout cannot start. No amount has been charged.";
  }
  return "Secure checkout is not available right now. No amount has been charged.";
}

const trustPoints = [
  { icon: ShieldCheckIcon, label: "Secure & reliable" },
  { icon: LockIcon, label: "No account needed" },
  { icon: ClockIcon, label: "Verified confirmation" },
];

function CheckoutHero({
  title,
  accent,
  description,
}: {
  title: string;
  accent: string;
  description: string;
}) {
  return (
    <div className="max-w-2xl">
      <span className="inline-flex items-center gap-2 rounded-full bg-[#dcebd9] fixed-light px-4 py-2 text-xs font-semibold text-brand-text shadow-sm sm:text-sm">
        <BoltIcon className="h-4 w-4 text-accent" aria-hidden="true" />
        Secure guest checkout
      </span>
      <h1 className="mt-6 text-[2.5rem] font-extrabold leading-[1.04] tracking-tight text-brand-text sm:text-5xl lg:text-[3.5rem]">
        {title} <span className="text-accent">{accent}</span>
      </h1>
      <p className="mt-4 max-w-xl text-base leading-8 text-ink/75 sm:text-lg">
        {description}
      </p>
      <ul className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        {trustPoints.map((item) => {
          const Icon = item.icon;
          return (
            <li
              key={item.label}
              className="flex items-center gap-2 text-sm font-semibold text-ink/80"
            >
              <Icon className="h-5 w-5 text-brand-text" aria-hidden="true" />
              {item.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CheckoutBackdrop({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden bg-[linear-gradient(180deg,#fdfbf2_0%,#faf6e9_72%,#f8f7f2_100%)] fixed-light">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-44 -top-64 h-[30rem] w-[30rem] rounded-full bg-brand sm:-right-32"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-[42%] hidden h-72 w-72 rounded-full bg-accent lg:block"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 bottom-24 h-48 w-48 rounded-full bg-[#e4efe0] fixed-light"
      />
      <div className="relative mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 sm:py-14 lg:py-16">
        {children}
      </div>
    </div>
  );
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
      <CheckoutBackdrop>
        <CheckoutHero
          title="This payment link isn’t"
          accent="available."
          description="Check the link you were given, or ask the business that shared it for a new one."
        />

        <div className="mt-10 grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="rounded-3xl bg-white p-6 shadow-[0_18px_40px_-38px_rgba(16,61,50,0.45)] ring-1 ring-line/70 sm:p-8">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-strong">
              <ReceiptIcon className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-brand-text">
              {notFound ? "Payment link not found" : "Payment link unavailable"}
            </h2>
            <p className="mt-3 text-sm leading-7 text-ink/65">
              {notFound
                ? "This payment link does not exist, or it has been removed. Check the link you were given and try again."
                : linkResult.message}
            </p>
            <div className="mt-6 rounded-2xl border border-line bg-ivory/60 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/55">
                Payment reference
              </p>
              <p className="mt-2 break-all font-mono text-sm text-ink">
                {reference}
              </p>
            </div>
            <p className="mt-5 flex items-start gap-2 text-xs leading-5 text-ink/55">
              <LockIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              No amount has been charged for an unavailable link.
            </p>
          </div>

          <div className="rounded-3xl bg-white p-6 shadow-[0_18px_40px_-38px_rgba(16,61,50,0.45)] ring-1 ring-line/70 sm:p-8">
            <h3 className="text-base font-bold text-ink">Payment summary</h3>
            <dl className="mt-5 space-y-4 border-t border-line pt-5 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-ink/55">Amount</dt>
                <dd className="font-medium text-ink">Unavailable</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-ink/55">Currency</dt>
                <dd className="font-medium text-ink">Unavailable</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-ink/55">Status</dt>
                <dd>
                  <Badge tone="muted">Not loaded</Badge>
                </dd>
              </div>
            </dl>
            <div className="mt-6 rounded-2xl bg-brand-soft/60 p-4 text-sm leading-7 text-ink/70">
              <div className="flex items-start gap-3">
                <ShieldCheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-brand-text" />
                <p>
                  When this link is active, you’ll see the business name,
                  amount and payment details here before paying.
                </p>
              </div>
            </div>
            <div className="mt-6 border-t border-line pt-5">
              <PoweredByRoyce />
            </div>
          </div>
        </div>
      </CheckoutBackdrop>
    );
  }

  const link = linkResult.data;
  const catalog = catalogResult.ok ? catalogResult.data : null;
  const checkoutAvailable =
    link.checkoutAvailable && Boolean(catalog) && chargeCurrencies(catalog!).length > 0;

  return (
    <CheckoutBackdrop>
      <CheckoutHero
        title="Complete your"
        accent="payment."
        description="Review your order and pay securely through SHONAX. No SHONAX account, login or registration is required."
      />

      <div className="mt-10 grid items-start gap-6 lg:mt-12 lg:grid-cols-[0.95fr_1.05fr]">
        {/* Order summary: first on mobile, sticky left column on desktop */}
        <aside
          aria-label="Payment summary"
          className="rounded-3xl bg-white p-6 shadow-[0_18px_40px_-38px_rgba(16,61,50,0.45)] ring-1 ring-line/70 sm:p-8 lg:sticky lg:top-8"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#dff0e2] fixed-light text-brand-text">
              <ReceiptIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/55">
                Payment for
              </p>
              <p className="truncate text-sm font-bold text-brand-text">
                {link.businessName}
              </p>
            </div>
          </div>

          {link.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={link.imageUrl}
              alt=""
              className="mt-5 h-44 w-full rounded-2xl object-cover"
            />
          ) : null}

          <div className="mt-5 flex flex-wrap items-start justify-between gap-3">
            <h2 className="min-w-0 break-words text-2xl font-extrabold tracking-tight text-brand-text">
              {link.title}
            </h2>
            <Badge tone={link.status === "active" ? "neutral" : "muted"}>
              {link.status === "active" ? "Active link" : "Unavailable"}
            </Badge>
          </div>
          {link.description ? (
            <p className="mt-2 text-sm leading-7 text-ink/65">
              {link.description}
            </p>
          ) : null}

          <div className="mt-6 rounded-2xl bg-[#fbf8ee] fixed-light p-5 ring-1 ring-line/60">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/55">
              Amount due
            </p>
            <p className="mt-1 break-words text-3xl font-extrabold tracking-tight text-brand-text">
              {formatMinorCurrency(link.amountMinor, link.currency)}
            </p>
            <p className="mt-1 text-xs text-ink/55">
              The exact amount is confirmed again at checkout.
            </p>
          </div>

          <dl className="mt-5 space-y-3 border-t border-line pt-5 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="shrink-0 text-ink/55">Pricing currency</dt>
              <dd className="font-medium text-ink">{link.currency}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="shrink-0 text-ink/55">Reference</dt>
              <dd className="min-w-0 break-all text-right font-mono text-xs text-ink">
                {reference}
              </dd>
            </div>
          </dl>

          <div className="mt-5 rounded-2xl bg-ivory p-4">
            <div className="flex items-start gap-3">
              <LockIcon className="mt-0.5 h-5 w-5 shrink-0 text-brand-text" />
              <div>
                <p className="text-sm font-semibold text-ink">Secure payment</p>
                <p className="mt-1 text-xs leading-6 text-ink/60">
                  You’ll review your details here first, then continue to a
                  secure payment page to pay. Card details are entered there —
                  SHONAX never stores your card details, and your payment is
                  confirmed only once it has been verified.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 border-t border-line pt-5">
            <PoweredByRoyce />
          </div>
        </aside>

        {/* Checkout form column */}
        <div className="rounded-3xl bg-white p-6 shadow-[0_18px_40px_-38px_rgba(16,61,50,0.45)] ring-1 ring-line/70 sm:p-8">
          {checkoutAvailable ? (
            <GuestCheckoutForm
              linkCode={link.code}
              catalog={catalog!}
              baseAmountMinor={link.amountMinor}
              baseCurrency={link.currency}
              collectName={link.collectName}
              collectPhone={link.collectPhone}
              customFields={link.customFields}
            />
          ) : (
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
          )}
        </div>
      </div>
    </CheckoutBackdrop>
  );
}
