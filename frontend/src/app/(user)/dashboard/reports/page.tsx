import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/dashboard/coming-soon";
import { BarChartIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Reports & Exports",
  description: "Download financial reports for your SHONAX account.",
  robots: { index: false, follow: false },
};

export default function ReportsPage() {
  return (
    <ComingSoonPage
      title="Reports & Exports"
      description="Download clear financial reports from your verified payment history."
      icon={BarChartIcon}
      dependencies={[
        "A verified transaction history that reports can be generated from.",
        "Server-side report generation with date-range filtering.",
        "Secure export delivery that never exposes another account's records.",
      ]}
      note="Reports and exports will be enabled once transaction history exists. No sample reports or fabricated totals are available."
    />
  );
}
