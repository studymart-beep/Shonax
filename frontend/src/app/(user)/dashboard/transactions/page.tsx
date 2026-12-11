import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/dashboard/coming-soon";
import { ReceiptIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Transactions",
  description: "Review your SHONAX payment records.",
  robots: { index: false, follow: false },
};

export default function TransactionsPage() {
  return (
    <ComingSoonPage
      title="Transactions"
      description="Review every payment collected through your workspace."
      icon={ReceiptIcon}
      dependencies={[
        "Verified payment records written by a connected payment provider.",
        "Provider webhook reconciliation so status changes are trustworthy.",
        "Server-side filtering and pagination for your own records only.",
      ]}
      note="Transaction history will appear here after payments are recorded and verified. The dashboard never substitutes sample transactions."
    />
  );
}
