import type { Metadata } from "next";
import Link from "next/link";
import { CreatePaymentLinkForm } from "@/components/dashboard/create-payment-link-form";
import { ArrowLeftIcon } from "@/components/ui/icons";
import {
  getPublicCurrencyCatalog,
} from "@/lib/api/resources";
import { getAccountSettingsCached } from "@/lib/dashboard/preferences";
import { ROUTES } from "@/lib/routes";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Create Payment Link",
  description: "Create a new SHONAX collection link.",
  robots: { index: false, follow: false },
};

export default async function CreatePaymentLinkPage() {
  const [, settings, catalog] = await Promise.all([
    requireVerifiedUser(),
    getAccountSettingsCached(),
    getPublicCurrencyCatalog(),
  ]);
  const currency = settings.ok ? settings.data.payoutCurrency : "USD";
  const currencies = catalog.ok ? catalog.data.currencies : [];

  return (
    <div className="w-full">
      <header>
        <Link
          href={ROUTES.dashboardPaymentLinks}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#5b6478] transition-colors hover:text-[#0b6b2c]"
        >
          <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
          Back to Payment Links
        </Link>
        <h1 className="mt-3 text-2xl font-extrabold tracking-[-0.02em] text-[#0f172a] sm:text-3xl">
          Create Payment Link
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-[#5b6478]">
          Set up a payment link and choose the information you want to collect
          from your customers.
        </p>
      </header>

      <div className="mt-6">
        <CreatePaymentLinkForm
          defaultCurrency={currency}
          currencies={currencies}
        />
      </div>
    </div>
  );
}
