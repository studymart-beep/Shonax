import type { Metadata } from "next";
import {
  getPublicCurrencyCatalog,
  getPublicPaymentLinkBySlug,
} from "@/lib/api/resources";
import { CheckoutView } from "@/components/payments/checkout-view";

type PageProps = {
  params: Promise<{ slug: string }>;
};

/**
 * Branded public checkout URL (`/p/coursereg`).
 *
 * The slug is only an alias for reading the link: checkout, uploads and FX
 * quotes still use the internal code returned by the API, so no internal id
 * is exposed in the address bar.
 */
export const instant = false;

export const metadata: Metadata = {
  title: "Pay securely",
  description:
    "Complete a SHONAX payment link checkout. No SHONAX account or registration is required.",
  robots: { index: false, follow: false },
};

export default async function BrandedPaymentPage({ params }: PageProps) {
  const { slug } = await params;
  const [linkResult, catalogResult] = await Promise.all([
    getPublicPaymentLinkBySlug(slug),
    getPublicCurrencyCatalog(),
  ]);

  return (
    <CheckoutView
      link={linkResult.ok ? linkResult.data : null}
      catalog={catalogResult.ok ? catalogResult.data : null}
      notFound={!linkResult.ok && linkResult.reason === "not_found"}
      unavailableMessage={linkResult.ok ? undefined : linkResult.message}
      reference={slug}
    />
  );
}
