import type { Metadata } from "next";
import Link from "next/link";
import { getPaymentLinkByCode } from "@shonax/backend/payments";
import { ROUTES } from "@/lib/routes";
import { PoweredByRoyce, ShonaxLogo } from "@/components/brand/logo";
import { Badge, Notice } from "@/components/ui/feedback";
import { buttonClasses } from "@/components/ui/button";
import { TextField } from "@/components/ui/form-field";
import { LockIcon, ShieldCheckIcon } from "@/components/ui/icons";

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

function formatAmount(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export default async function GuestPaymentPage({ params }: PageProps) {
  const { linkCode } = await params;
  const link = await getPaymentLinkByCode(linkCode);
  const reference = linkCode;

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
            <h1 className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-brand sm:text-4xl">
              Complete your payment.
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-ink/70 sm:text-base">
              Pay securely through SHONAX. No SHONAX account, login, or
              registration is required.
            </p>
          </div>
          <Badge tone="neutral">Guest checkout</Badge>
        </div>

        {!link ? (
          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="rounded-3xl border border-line bg-white p-6 sm:p-8">
              <Badge tone="muted">Payment link</Badge>
              <h2 className="mt-4 text-2xl font-semibold tracking-[-0.02em] text-brand">
                Payment link unavailable
              </h2>
              <p className="mt-3 text-sm leading-7 text-ink/70">
                This payment link could not be loaded right now. It may be
                unavailable, expired, or the SHONAX service is not fully
                connected yet.
              </p>
              <Notice
                tone="warning"
                title="No payment can be processed"
                className="mt-6"
              >
                SHONAX does not confirm payments without verified backend and
                payment-provider confirmation. No amount has been charged.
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
                  <ShieldCheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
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
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="rounded-3xl border border-line bg-white p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/65">
                    {link.business.businessName}
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-brand">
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

              {link.status !== "active" ? (
                <Notice tone="warning" title="This payment link is not active" className="mt-6">
                  This link cannot accept payments right now. No amount has been charged.
                </Notice>
              ) : (
                <>
                  <Notice tone="info" title="Payment processing not connected" className="mt-6">
                    This is a checkout interface preview. Payments are only confirmed after
                    verified backend and payment-provider confirmation.
                  </Notice>

                  <form className="mt-6">
                    <fieldset disabled className="space-y-5">
                      <div className="grid gap-5 sm:grid-cols-2">
                        <TextField id="pay-name" name="name" label="Full name" placeholder="Your full name" autoComplete="name" />
                        <TextField id="pay-email" name="email" type="email" label="Email address" placeholder="you@example.com" autoComplete="email" />
                      </div>
                      <TextField id="pay-phone" name="phone" type="tel" label="Phone number (optional)" placeholder="Your phone number" autoComplete="tel" />
                      {link.customFields.map((field) => (
                        <TextField
                          key={field.id}
                          id={`pay-${field.id}`}
                          name={field.id}
                          type={field.type}
                          label={field.label}
                          placeholder={field.label}
                          required={field.required}
                        />
                      ))}
                      <button type="submit" className={buttonClasses("primary", "lg", "w-full")}>
                        Pay now
                      </button>
                    </fieldset>
                  </form>
                </>
              )}
            </div>

            <div className="space-y-6">
              <div className="rounded-3xl border border-line bg-white p-6 sm:p-8">
                <h3 className="text-base font-semibold text-ink">Payment summary</h3>
                <div className="mt-5 space-y-4 border-t border-line pt-5 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-ink/65">Payment for</span>
                    <span className="font-medium text-ink">{link.title}</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-ink/65">Amount</span>
                    <span className="text-lg font-semibold text-brand">{formatAmount(link.amount, link.currency)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-ink/65">Currency</span>
                    <span className="font-medium text-ink">{link.currency}</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-ink/65">Reference</span>
                    <span className="font-mono text-xs text-ink">{reference}</span>
                  </div>
                </div>
                <div className="mt-6 rounded-2xl bg-ivory p-4">
                  <div className="flex items-start gap-3">
                    <LockIcon className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
                    <div>
                      <p className="text-sm font-medium text-ink">Secure payment information</p>
                      <p className="mt-1 text-xs leading-6 text-ink/65">
                        Payment details are processed securely when a verified payment
                        provider is connected. SHONAX will only show a receipt after
                        confirmed payment.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl border border-line bg-white p-6">
                <p className="text-sm font-semibold text-ink">Receipt &amp; confirmation</p>
                <p className="mt-2 text-sm leading-7 text-ink/65">
                  After a verified payment, a confirmation reference and receipt
                  will be shown here and sent to the email provided.
                </p>
                <div className="mt-5 border-t border-line pt-5">
                  <PoweredByRoyce />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
