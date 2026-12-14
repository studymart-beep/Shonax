import type { Metadata } from "next";
import type { CurrencyCatalog, PublicPaymentLink } from "@shonax/backend/contracts";
import {
  getPublicCurrencyCatalog,
  getPublicPaymentLink,
} from "@/lib/api/resources";
import { ShonaxLogo } from "@/components/brand/logo";
import { GuestCheckoutForm } from "@/components/payments/guest-checkout-form";
import { LockIcon, ReceiptIcon } from "@/components/ui/icons";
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

function CheckoutShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed-light relative isolate flex min-h-svh flex-col overflow-hidden bg-[#fdf7ec] text-ink">
      {/* Decorative brand shapes, matching the reference composition. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden lg:block">
        <div className="absolute -right-28 -top-40 h-[30rem] w-[30rem] rounded-full bg-[#e8c27c]" />
        <div className="absolute -right-24 -top-32 h-[28rem] w-[28rem] rounded-full bg-[#103d2a]" />
        <div className="absolute -left-24 top-[30rem] h-72 w-72 rounded-full bg-[#e8c27c]" />
        <div className="absolute -left-20 top-[31rem] h-64 w-64 rounded-full bg-[#103d2a]" />
      </div>

      <header className="relative mx-auto flex w-full max-w-[1276px] items-center justify-between gap-4 px-5 pt-6 sm:px-8 sm:pt-8">
        <ShonaxLogo priority size="lg" />
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[#0a3d26] sm:gap-2 sm:text-[19px]">
          <LockIcon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
          Secure Checkout
        </span>
      </header>

      <main className="relative mx-auto w-full max-w-[1276px] flex-1 px-5 pb-10 pt-6 sm:px-8 sm:pt-7">
        {children}
      </main>
    </div>
  );
}

/**
 * Soft botanical artwork used in the order-summary panel. It is decorative
 * only: the exact composition is an adaptation of the approved reference.
 */
function BotanicalArt({
  className = "",
  flip = false,
}: {
  className?: string;
  flip?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 520 270"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className={className}
      style={flip ? { transform: "scaleY(-1)" } : undefined}
      fill="none"
    >
      <path
        d="M520 18c-92-24-188-8-266 44-62 41-108 96-148 148 102 10 198-16 282-68 56-34 98-72 132-124Z"
        fill="#eef2e0"
      />
      <path
        d="M520 84c-78-20-160-2-226 40-48 31-84 72-114 112 86 6 166-20 236-64 42-26 76-54 104-88Z"
        fill="#dbe7cc"
      />
      <path
        d="M520 146c-64-14-132 4-186 38-36 23-64 50-88 78 70 4 134-18 190-50 32-19 58-40 84-66Z"
        fill="#e9efdb"
      />
      <path
        d="M500 198c-62-46-134-58-202-36-44 14-82 42-112 74 48 24 102 30 154 16 62-18 112-32 160-54Z"
        fill="#0b4329"
      />
      <path
        d="M462 214c-44-26-92-32-138-18-28 8-52 24-70 44 32 12 68 14 102 6 40-10 74-20 106-32Z"
        fill="#11603b"
      />
      <circle cx="352" cy="96" r="11" fill="#dcb96b" />
      <circle cx="390" cy="128" r="7" fill="#c99b45" />
      <circle cx="318" cy="60" r="5" fill="#e3c98f" />
    </svg>
  );
}

function OrderSummaryPanel({ link }: { link: PublicPaymentLink }) {
  const rows: Array<{ label: string; value: React.ReactNode }> = [
    { label: "Merchant", value: link.businessName },
    {
      label: "Amount",
      value: (
        <span className="text-[#0a4a2d]">
          {formatMinorCurrency(link.amountMinor, link.currency)}
        </span>
      ),
    },
    { label: "Currency", value: link.currency.toUpperCase() },
  ];

  return (
    <aside
      aria-label="Order summary"
      className="relative flex flex-col overflow-hidden bg-[#fbf7ef] px-6 py-8 sm:p-10"
    >
      <BotanicalArt className="pointer-events-none absolute -right-10 -top-4 hidden h-[264px] w-[115%] max-w-none lg:block" />
      <BotanicalArt
        flip
        className="pointer-events-none absolute -bottom-4 -right-12 hidden h-[190px] w-[110%] max-w-none lg:block"
      />

      <div className="relative lg:mt-[268px]">
        {link.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={link.imageUrl}
            alt=""
            className="mb-6 h-40 w-full rounded-2xl object-cover sm:h-48"
          />
        ) : null}
        <h2 className="text-2xl font-extrabold tracking-tight text-[#0a3d26] sm:text-[30px]">
          Order Summary
        </h2>
        <dl className="mt-6 border-t border-[#ededea]">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-start justify-between gap-4 border-b border-[#ededea] py-6 text-[15px] sm:text-[17px]"
            >
              <dt className="text-[#0f172a]">{row.label}</dt>
              <dd className="min-w-0 break-words text-right font-semibold text-[#0f172a]">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </aside>
  );
}

function UnavailableLink({
  notFound,
  message,
  reference,
}: {
  notFound: boolean;
  message: string;
  reference: string;
}) {
  return (
    <div className="mx-auto w-full max-w-2xl rounded-[28px] bg-white p-6 shadow-[0_30px_80px_-60px_rgba(16,61,50,0.55)] ring-1 ring-[#ece7dc] sm:p-10">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#e2f0e4] text-[#0f3d2a]">
        <ReceiptIcon className="h-7 w-7" aria-hidden="true" />
      </span>
      <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-[#0f172a] sm:text-3xl">
        {notFound ? "Payment link not found" : "Payment link unavailable"}
      </h1>
      <p className="mt-3 text-[15px] leading-7 text-[#55606f]">
        {notFound
          ? "This payment link does not exist, or it has been removed. Check the link you were given and try again."
          : message}
      </p>
      <div className="mt-7 rounded-2xl border border-[#e5e8ec] bg-[#fbf9f3] p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#55606f]">
          Payment reference
        </p>
        <p className="mt-2 break-all font-mono text-sm text-[#0f172a]">
          {reference}
        </p>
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
      <CheckoutShell>
        <UnavailableLink
          notFound={notFound}
          message={linkResult.message}
          reference={reference}
        />
      </CheckoutShell>
    );
  }

  const link = linkResult.data;
  const catalog = catalogResult.ok ? catalogResult.data : null;
  const checkoutAvailable =
    link.checkoutAvailable &&
    Boolean(catalog) &&
    chargeCurrencies(catalog!).length > 0;

  return (
    <CheckoutShell>
      <div className="overflow-hidden rounded-[28px] bg-white shadow-[0_40px_90px_-70px_rgba(16,61,50,0.65)] ring-1 ring-[#efe9dd] lg:grid lg:grid-cols-[1.466fr_1fr]">
        <div className="min-w-0 p-6 sm:p-10">
          {checkoutAvailable ? (
            <GuestCheckoutForm
              linkCode={link.code}
              catalog={catalog!}
              baseAmountMinor={link.amountMinor}
              baseCurrency={link.currency}
              collectName={link.collectName}
              collectPhone={link.collectPhone}
              customFields={link.customFields}
              businessName={link.businessName}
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
              businessName={link.businessName}
            />
          )}
        </div>
        <OrderSummaryPanel link={link} />
      </div>
    </CheckoutShell>
  );
}
