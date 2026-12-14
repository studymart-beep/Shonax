import type { Metadata } from "next";
import Link from "next/link";
import { PaymentResult } from "@/components/payments/payment-result";
import { PoweredByRoyce } from "@/components/brand/logo";
import { LockIcon, ReceiptIcon } from "@/components/ui/icons";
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
  searchParams: Promise<{ reference?: string; trxref?: string }>;
}) {
  const params = await searchParams;
  // Paystack appends both `reference` (which SHONAX sets) and `trxref`.
  // Accept either so a successful payment is never stranded as "pending"
  // just because the callback only carried one of them.
  const reference = (params.reference ?? params.trxref ?? "").trim();

  return (
    <div className="relative overflow-hidden bg-[linear-gradient(180deg,#fdfbf2_0%,#faf6e9_72%,#f8f7f2_100%)] fixed-light">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-44 -top-64 h-[30rem] w-[30rem] rounded-full bg-brand sm:-right-32"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 bottom-24 h-48 w-48 rounded-full bg-[#e4efe0] fixed-light"
      />

      <div className="relative mx-auto w-full max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#dcebd9] fixed-light px-4 py-2 text-xs font-semibold text-brand-text shadow-sm sm:text-sm">
            <LockIcon className="h-4 w-4 text-accent" aria-hidden="true" />
            Secure payment result
          </span>
          <h1 className="mt-6 text-[2.5rem] font-extrabold leading-[1.04] tracking-tight text-brand-text sm:text-5xl">
            Payment <span className="text-accent">status.</span>
          </h1>
          <p className="mt-4 text-base leading-8 text-ink/75">
            This page shows only confirmed payment status. It never marks a
            payment successful from a browser redirect.
          </p>
        </div>

        <section className="mt-10 rounded-3xl bg-white p-6 shadow-[0_18px_40px_-38px_rgba(16,61,50,0.45)] ring-1 ring-line/70 sm:p-8">
          {!reference ? (
            <>
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-strong">
                <ReceiptIcon className="h-6 w-6" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-brand-text">
                No payment reference
              </h2>
              <p className="mt-3 text-sm leading-7 text-ink/65">
                This page needs the payment reference from your checkout. Open
                the link you were given and complete checkout first.
              </p>
            </>
          ) : (
            <PaymentResultWithStatus reference={reference} />
          )}
        </section>

        <div className="mt-6 flex items-center justify-between gap-4">
          <Link
            href={ROUTES.home}
            className="text-sm font-semibold text-brand-text underline-offset-4 hover:underline"
          >
            SHONAX home
          </Link>
          <PoweredByRoyce />
        </div>
      </div>
    </div>
  );
}

async function PaymentResultWithStatus({ reference }: { reference: string }) {
  const result = await getPublicPaymentStatus(reference);

  if (result.ok) {
    return <PaymentResult reference={reference} initial={result.data} />;
  }

  return (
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
  );
}
