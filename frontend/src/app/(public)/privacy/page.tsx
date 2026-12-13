import type { Metadata } from "next";
import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { Badge } from "@/components/ui/feedback";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How SHONAX collects, uses and protects account, payment and transaction information.",
};

const sections: { heading: string; body: string[] }[] = [
  {
    heading: "Information we collect",
    body: [
      "Account information: when you create a SHONAX account we collect your name, email address, phone number, and — for business accounts — your business name and account type.",
      "Payment and checkout information: payment links include details such as the amount, currency, description and any custom fields set by the merchant. At checkout we collect the information needed to complete and record the payment, such as the payer's name, email address, phone number where requested, and any files or answers submitted through the payment link's fields.",
      "Transaction and payout records: we keep records of payments, their verified status, and payouts made to a connected payout account so both merchants and payers can follow every payment.",
      "Technical information: we collect limited technical and usage information, such as device and browser details and service logs, that is needed to operate and secure the service.",
    ],
  },
  {
    heading: "How we use information",
    body: [
      "We use the information above to provide SHONAX accounts, create and operate payment links, process and verify payments, send receipts and account notifications, and make payouts to connected payout accounts.",
      "We also use information to maintain the security of the service, prevent fraud and misuse, troubleshoot problems, and meet legal and regulatory obligations.",
      "Card details are entered on the secure payment page. SHONAX does not store your card details.",
    ],
  },
  {
    heading: "Sharing information",
    body: [
      "We share information only as needed to operate the service — for example with the payment and infrastructure providers that process payments and host this platform — or where required by law. We do not sell personal information.",
      "A payment is only shown as successful after it has been verified server-side. Information shown on a payment link, such as the business name, amount and description, is provided by the merchant who created the link.",
    ],
  },
  {
    heading: "Retention and security",
    body: [
      "We keep account, payment and transaction information for as long as it is needed to provide the service and to meet legal and accounting obligations.",
      "We apply reasonable technical and organisational safeguards to protect information. No system is completely secure, and we cannot guarantee absolute security.",
    ],
  },
  {
    heading: "Your choices and contact",
    body: [
      "You can review and update much of your account information from your account settings. For privacy questions or requests, contact us through the Help & Support page in your account, and we will respond to your request.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="bg-ivory">
      <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
        <Badge tone="muted">Privacy Policy</Badge>
        <h1 className="mt-4 text-3xl font-semibold tracking-[-0.035em] text-brand-text sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="mt-3 text-sm leading-7 text-ink/65">
          Last updated: December 2026. This policy explains what information
          SHONAX collects when you create an account, use a payment link, or
          make a payment, and how that information is used.
        </p>

        <div className="mt-8 space-y-8">
          {sections.map((section) => (
            <section key={section.heading}>
              <h2 className="text-lg font-semibold text-brand-text">
                {section.heading}
              </h2>
              {section.body.map((paragraph) => (
                <p
                  key={paragraph}
                  className="mt-2 text-sm leading-7 text-ink/70"
                >
                  {paragraph}
                </p>
              ))}
            </section>
          ))}
        </div>

        <p className="mt-10 border-t border-line pt-6 text-sm leading-7 text-ink/65">
          See also our{" "}
          <Link
            href={ROUTES.terms}
            className="font-semibold text-brand-text underline decoration-brand/40 underline-offset-4"
          >
            Terms of Service
          </Link>
          . For privacy questions, contact us through the{" "}
          <Link
            href={ROUTES.dashboardHelp}
            className="font-semibold text-brand-text underline decoration-brand/40 underline-offset-4"
          >
            Help &amp; Support
          </Link>{" "}
          page.
        </p>
      </div>
    </div>
  );
}
