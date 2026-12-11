import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/dashboard/coming-soon";
import { PlusIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Create Payment Link",
  description: "Create a new SHONAX collection link.",
  robots: { index: false, follow: false },
};

export default function CreatePaymentLinkPage() {
  return (
    <ComingSoonPage
      title="Create Payment Link"
      description="Build a shareable collection link for your customers."
      icon={PlusIcon}
      dependencies={[
        "A payment-links table with Row Level Security scoped to the signed-in owner.",
        "A connected payment provider and checkout flow for collecting funds.",
        "A server-side action that validates amounts, currency and link settings.",
      ]}
      note="Creating links will be enabled when payment links and a payment provider are connected. The form is intentionally not rendered, so no fake link can be created."
    />
  );
}
