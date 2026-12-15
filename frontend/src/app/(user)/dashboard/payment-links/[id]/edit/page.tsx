import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { PaymentLinkForm } from "@/components/dashboard/payment-link-form";
import { Badge, Notice } from "@/components/ui/feedback";
import { getPaymentLink, getPublicCurrencyCatalog } from "@/lib/api/resources";
import { getAccountSettingsCached } from "@/lib/dashboard/preferences";
import { ROUTES } from "@/lib/routes";
import { requireVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Edit Payment Link",
  description: "Update a SHONAX payment link.",
  robots: { index: false, follow: false },
};

export default async function EditPaymentLinkPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [, , result, catalog, settings] = await Promise.all([
    params,
    requireVerifiedUser(),
    params.then((value) => getPaymentLink(value.id)),
    getPublicCurrencyCatalog(),
    getAccountSettingsCached(),
  ]);
  const currencyOptions = catalog.ok
    ? catalog.data.currencies.map((item) => item.code)
    : [];
  const timeZone = settings.ok ? settings.data.timezone : "UTC";

  if (!result.ok) {
    if (result.reason === "not_found") notFound();
    return (
      <div className="space-y-5">
        <DashboardPageHeader
          title="Edit Payment Link"
          breadcrumbs={[
            { label: "Payment Links", href: ROUTES.dashboardPaymentLinks },
            { label: "Edit" },
          ]}
        />
        <Notice tone="warning" title="Payment link is unavailable">
          {result.message}
        </Notice>
      </div>
    );
  }

  const link = result.data;

  return (
    <div className="space-y-5">
      <DashboardPageHeader
        title="Edit Payment Link"
        description="Update the link details. Past payments keep their original amount and currency."
        breadcrumbs={[
          { label: "Payment Links", href: ROUTES.dashboardPaymentLinks },
          { label: link.title, href: `${ROUTES.dashboardPaymentLinks}/${link.id}` },
          { label: "Edit" },
        ]}
        badge={<Badge tone="neutral">Server-audited</Badge>}
      />

      <section className="max-w-2xl rounded-2xl border border-line bg-white p-5 sm:p-6">
        <PaymentLinkForm
          link={link}
          currencyOptions={currencyOptions}
          timeZone={timeZone}
        />
      </section>
    </div>
  );
}
