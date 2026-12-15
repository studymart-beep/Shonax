import type { Metadata } from "next";
import {
  getPublicCurrencyCatalog,
  getPublicPaymentLink,
} from "@/lib/api/resources";
import { CheckoutView } from "@/components/payments/checkout-view";

type PageProps = {
  params: Promise<{ linkCode: string }>;
};

/**
 * Legacy public checkout URL. It stays valid forever so previously shared
 * links keep working; new links share the branded `/p/<slug>` URL.
 */
export const instant = false;

export const metadata: Metadata = {
  title: "Pay securely",
  description:
    "Complete a SHONAX payment link checkout. No SHONAX account or registration is required.",
  robots: { index: false, follow: false },
};

export default async function GuestPaymentPage({ params }: PageProps) {
  const { linkCode } = await params;
  const [linkResult, catalogResult] = await Promise.all([
    getPublicPaymentLink(linkCode),
    getPublicCurrencyCatalog(),
  ]);

  return (
    <CheckoutView
      link={linkResult.ok ? linkResult.data : null}
      catalog={catalogResult.ok ? catalogResult.data : null}
      notFound={!linkResult.ok && linkResult.reason === "not_found"}
      unavailableMessage={linkResult.ok ? undefined : linkResult.message}
      reference={linkCode}
    />
  );
}
