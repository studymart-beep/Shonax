import type { Metadata } from "next";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { PaymentLinkForm } from "@/components/dashboard/payment-link-form";
import { Badge } from "@/components/ui/feedback";
import { getAccountSettings } from "@/lib/api/resources";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Create Payment Link",
  description: "Create a new SHONAX collection link.",
  robots: { index: false, follow: false },
};

export default async function CreatePaymentLinkPage() {
  await requireVerifiedUser();
  const settings = await getAccountSettings();
  const currency = settings.ok ? settings.data.payoutCurrency : "USD";

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Create Payment Link"
        description="Build a shareable collection link for your customers. Guest checkout requires no SHONAX account."
        breadcrumbs={[
          { label: "Payment Links", href: "/dashboard/payment-links" },
          { label: "Create" },
        ]}
        badge={<Badge tone="neutral">Stored securely</Badge>}
      />

      <section className="max-w-2xl rounded-2xl border border-line bg-white p-5 sm:p-6">
        <PaymentLinkForm defaultCurrency={currency} />
      </section>
    </div>
  );
}
