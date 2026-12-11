import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/dashboard/coming-soon";
import { LinkIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Payment Links",
  description: "Manage your SHONAX collection links.",
  robots: { index: false, follow: false },
};

export default function PaymentLinksPage() {
  return (
    <ComingSoonPage
      title="Payment Links"
      description="Manage the links you share with customers to collect payments."
      icon={LinkIcon}
      dependencies={[
        "Stored payment links owned by your account, protected by Row Level Security.",
        "Server-side status and expiry rules for active, disabled and expired links.",
        "Payment provider integration so a link can complete a real collection.",
      ]}
      note="Your link list will appear here once payment links are stored in the database. No example links are displayed."
    />
  );
}
