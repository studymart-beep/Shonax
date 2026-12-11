import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/dashboard/coming-soon";
import { WalletIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Payouts",
  description: "Review settlement and payout history for your SHONAX account.",
  robots: { index: false, follow: false },
};

export default function PayoutsPage() {
  return (
    <ComingSoonPage
      title="Payouts"
      description="Track settlements from collected payments to your payout account."
      icon={WalletIcon}
      dependencies={[
        "A payout and settlement data model linked to verified payments.",
        "Payment provider payout integration and reconciliation.",
        "Server-side payout status checks scoped to your own account.",
      ]}
      note="Payout history will appear here once settlements are connected. No estimated balances or placeholder payouts are displayed."
    />
  );
}
