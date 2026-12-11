import type { Metadata } from "next";
import { ComingSoonPage } from "@/components/dashboard/coming-soon";
import { UsersIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Customers",
  description: "See the customers who have paid you through SHONAX.",
  robots: { index: false, follow: false },
};

export default function CustomersPage() {
  return (
    <ComingSoonPage
      title="Customers"
      description="See the people and businesses behind your verified payments."
      icon={UsersIcon}
      dependencies={[
        "Customer records derived from verified payment activity.",
        "Row Level Security policies that expose only your own customers.",
        "A server-side customer list with search and pagination.",
      ]}
      note="Customer records will appear here once payments are connected. No demo customers or invented contact details are shown."
    />
  );
}
