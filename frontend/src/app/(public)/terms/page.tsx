import type { Metadata } from "next";
import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { Badge } from "@/components/ui/feedback";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "The terms that govern SHONAX accounts, payment links, checkout and payouts.",
};

const sections: { heading: string; body: string[] }[] = [
  {
    heading: "Using SHONAX",
    body: [
      "These terms govern your use of SHONAX, including creating an account, creating payment links, completing guest checkout, and receiving payouts. By creating an account or using a payment link, you agree to these terms.",
      "You are responsible for keeping your account credentials secure and for activity that occurs under your account. SHONAX accounts are for the account holder's own lawful use.",
    ],
  },
  {
    heading: "Accounts and information",
    body: [
      "You must provide accurate information when you register, including your name, email address, phone number and, for business accounts, your business name. You are responsible for keeping this information up to date.",
      "We may restrict or close an account that provides false information or that is used in breach of these terms.",
    ],
  },
  {
    heading: "Payment links and checkout",
    body: [
      "Merchants are responsible for the accuracy and lawfulness of their payment links, including titles, descriptions, amounts, currencies and any custom fields or files they request from payers.",
      "Before paying, payers are shown the listed amount and, where conversion applies, the amount to be charged in the chosen currency. A foreign-currency quote is locked for a short period and uses a daily reference rate, which is not a live market rate.",
      "A payment is shown as successful only after it has been verified. Returning to SHONAX from a payment page does not by itself confirm that a payment succeeded.",
    ],
  },
  {
    heading: "Charges and payouts",
    body: [
      "Payments are completed on a secure payment page. SHONAX confirms a payment only once it has been verified, and records of verified payments are kept in the merchant's account.",
      "Payouts are made to the payout account connected to the merchant's account. A merchant must connect a payout account before payments can be received through a payment link, and payouts are subject to verification and availability.",
    ],
  },
  {
    heading: "Acceptable use",
    body: [
      "You must not use SHONAX for unlawful purposes, fraud, or to mislead payers about what they are paying for. You must not infringe the rights of others, attempt to interfere with the service or its security, or misuse another person's account or payment information.",
    ],
  },
  {
    heading: "Availability and changes",
    body: [
      "We may change, suspend or discontinue parts of the service, including payment features, at any time. Where a payment link cannot accept payments, no amount is charged to the payer.",
      "We may update these terms from time to time. The version published on this page applies from its last-updated date.",
    ],
  },
  {
    heading: "Contact",
    body: [
      "Questions about these terms or about your account can be sent through the Help & Support page in your account.",
    ],
  },
];

export default function TermsPage() {
  return (
    <div className="bg-ivory">
      <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
        <Badge tone="muted">Terms of Service</Badge>
        <h1 className="mt-4 text-3xl font-semibold tracking-[-0.035em] text-brand-text sm:text-4xl">
          Terms of Service
        </h1>
        <p className="mt-3 text-sm leading-7 text-ink/65">
          Last updated: December 2026. These terms describe the rules for
          using SHONAX accounts, payment links, guest checkout and payouts.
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
            href={ROUTES.privacy}
            className="font-semibold text-brand-text underline decoration-brand/40 underline-offset-4"
          >
            Privacy Policy
          </Link>
          . For questions about these terms, contact us through the{" "}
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
