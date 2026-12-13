import type { Metadata } from "next";
import Link from "next/link";
import { PaymentLinkForm } from "@/components/dashboard/payment-link-form";
import { ArrowLeftIcon, LinkIcon, PlusIcon } from "@/components/ui/icons";
import {
  getAccountSettings,
  getPublicCurrencyCatalog,
} from "@/lib/api/resources";
import { ROUTES } from "@/lib/routes";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Create Payment Link",
  description: "Create a new SHONAX collection link.",
  robots: { index: false, follow: false },
};

export default async function CreatePaymentLinkPage() {
  await requireVerifiedUser();
  const [settings, catalog] = await Promise.all([
    getAccountSettings(),
    getPublicCurrencyCatalog(),
  ]);
  const currency = settings.ok ? settings.data.payoutCurrency : "USD";
  const currencyOptions = catalog.ok
    ? catalog.data.currencies.map((item) => item.code)
    : [];

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <div className="flex items-center gap-3">
        <Link
          href={ROUTES.dashboardPaymentLinks}
          aria-label="Back to payment links"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink transition-colors hover:text-brand-text"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <h1 className="text-xl font-bold tracking-[-0.02em] text-ink">
          Create Payment Link
        </h1>
      </div>

      <section className="rounded-3xl border border-line bg-white p-5 shadow-[0_18px_40px_-38px_rgba(16,61,50,0.45)] sm:p-8">
        <div className="mb-6 text-center">
          <div className="relative mx-auto w-fit">
            <PlusIcon
              aria-hidden="true"
              className="absolute -left-8 top-1 h-4 w-4 rotate-12 text-accent"
            />
            <PlusIcon
              aria-hidden="true"
              className="absolute -right-8 top-2 h-4 w-4 -rotate-12 text-[#1F9D55]"
            />
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#DFF3E4] fixed-light text-brand-text">
              <LinkIcon className="h-9 w-9" />
            </span>
          </div>
          <h2 className="mt-4 text-xl font-bold tracking-[-0.02em] text-ink">
            Create a Payment Link
          </h2>
          <p className="mx-auto mt-1.5 max-w-xs text-sm leading-6 text-ink/60">
            Let customers pay you easily with a secure payment link.
          </p>
        </div>

        <PaymentLinkForm
          defaultCurrency={currency}
          currencyOptions={currencyOptions}
        />
      </section>
    </div>
  );
}
