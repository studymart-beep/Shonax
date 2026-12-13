import type { Metadata } from "next";
import Link from "next/link";
import { PaymentResult } from "@/components/payments/payment-result";
import { PoweredByRoyce, ShonaxLogo } from "@/components/brand/logo";
import { Badge, Notice } from "@/components/ui/feedback";
import { getPublicPaymentStatus } from "@/lib/api/resources";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Payment result",
  description: "Check the verified status of a SHONAX payment.",
  robots: { index: false, follow: false },
};

export const instant = false;

export default async function PaymentResultPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string }>;
}) {
  const params = await searchParams;
  const reference = (params.reference ?? "").trim();

  if (!reference) {
    return (
      <div className="bg-ivory">
        <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
          <Link href={ROUTES.home} aria-label="SHONAX home" className="inline-flex rounded-md">
            <ShonaxLogo />
          </Link>
          <div className="mt-8 rounded-3xl border border-line bg-white p-6 sm:p-8">
            <Badge tone="muted">Payment result</Badge>
            <h1 className="mt-3 text-2xl font-semibold text-brand-text">
              No payment reference
            </h1>
            <Notice tone="warning" title="Nothing to check" className="mt-5">
              This page needs the payment reference from your checkout. Open the
              link you were given and complete checkout first.
            </Notice>
          </div>
        </div>
      </div>
    );
  }

  const result = await getPublicPaymentStatus(reference);

  return (
    <div className="bg-ivory">
      <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link href={ROUTES.home} aria-label="SHONAX home" className="inline-flex rounded-md">
              <ShonaxLogo />
            </Link>
            <p className="mt-4 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/65">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              Secure payment result
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-brand-text">
              Payment status.
            </h1>
            <p className="mt-2 text-sm leading-7 text-ink/65">
              This page shows only confirmed payment status. It never marks
              a payment successful from a browser redirect.
            </p>
          </div>
          <Badge tone="neutral">Guest checkout</Badge>
        </div>

        <section className="mt-6 rounded-3xl border border-line bg-white p-6 sm:p-8">
          {result.ok ? (
            <PaymentResult reference={reference} initial={result.data} />
          ) : (
            <PaymentResult
              reference={reference}
              initial={null}
              initialError={result.message}
              initialNotFound={
                result.reason === "not_found" ||
                result.code === "not_found" ||
                result.status === 404
              }
            />
          )}
        </section>

        <div className="mt-6 flex items-center justify-between gap-4">
          <Link href={ROUTES.home} className="text-sm font-semibold text-brand-text">
            SHONAX home
          </Link>
          <PoweredByRoyce />
        </div>
      </div>
    </div>
  );
}
