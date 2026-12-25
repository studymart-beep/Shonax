import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/public/legal-page";
import { publicPageMetadata } from "@/lib/seo";

export const metadata: Metadata = publicPageMetadata({
  title: "Terms and Conditions",
  ogTitle: "SHONAX Terms and Conditions",
  description:
    "The terms that apply to merchants and customers using SHONAX payment links, custom payment forms and the SHONAX dashboard.",
  path: "/terms",
});

const sections: LegalSection[] = [
  {
    id: "what-shonax-does",
    title: "Who we are and what SHONAX does",
    paragraphs: [
      "SHONAX is a payment collection platform. Merchants create payment links, buyers open those links and pay, and merchants can review their payment records in a dashboard.",
      "Online payments on SHONAX are processed by Paystack, a licensed payment provider. SHONAX is not a bank and does not itself hold or custody buyer funds. Paystack handles the payment checkout, card and bank channels, settlement to merchants and the processing charges described below.",
      "Where SHONAX refers to “we”, “us” or “our”, it refers to the operator of the SHONAX service. The registered legal entity name and business address are not stated on this page yet; they must be confirmed by the owner before publication.",
    ],
  },
  {
    id: "accounts",
    title: "Your account",
    paragraphs: [
      "You must provide accurate account information and keep it up to date. You are responsible for activity performed with your account credentials and for keeping your password, recovery codes and second factor secure.",
      "Tell us promptly if you believe your account or settlement details have been used without your permission. You can use the Help & Support page in your dashboard or the contact route described at the end of these terms.",
      "The service is intended for people who can enter into a binding contract. If you use SHONAX for a business, you confirm that you are authorised to act for that business.",
    ],
  },
  {
    id: "payment-links",
    title: "Payment links and checkout",
    paragraphs: [
      "Merchants are responsible for the content, price, currency, description, custom fields and legality of their payment links, and for the goods or services they offer. A payment link does not mean that SHONAX endorses a merchant or a product.",
      "Buyers are responsible for checking the merchant, amount and details shown on the checkout page before paying. A successful browser redirect is not proof of payment: SHONAX only treats a payment as successful after server-side verification by the payment provider or a signature-verified provider notification.",
      "Payment links can be disabled or can expire. Where an expiry date is offered, the link expires at the end of the selected day (23:59:59 UTC).",
    ],
  },
  {
    id: "fees-and-settlement",
    title: "Fees, processing charges and settlement",
    paragraphs: [
      "SHONAX charges a platform commission of 1% of the merchant amount of each successful transaction. The merchant receives 99% of that merchant amount.",
      "The Paystack processing fee is paid by the customer: it is added to the amount shown at checkout, separately from the merchant's price. SHONAX does not configure the platform or the merchant to absorb that processing fee. The estimate is based on the fee schedule configured for the charge currency and is recorded with the payment; the payment provider's actual fee is captured when the payment is verified.",
      "Merchant settlement is paid through Paystack to the settlement bank account registered by the merchant. Settlement timing, bank availability and any bank limits are controlled by Paystack and the banks, not by SHONAX.",
      "Changing a settlement bank account requires verification of the new account and an explicit confirmation. SHONAX only reports a change as successful when the payment provider confirms that the new details are stored. Settlement details are sensitive: review any unexpected change notification immediately.",
      "SHONAX does not mark a settlement or commission as paid without provider evidence. Ledger records are kept for reconciliation and can include pending, applied and reversed adjustments.",
    ],
  },
  {
    id: "refunds-disputes",
    title: "Refunds, chargebacks and disputes",
    paragraphs: [
      "Refund requests should first be raised with the merchant. Where a refund is issued, it is processed by the payment provider against the original transaction. Refunds can be partial or full, and the provider decides how and when the money reaches the buyer's bank or card issuer.",
      "A buyer can raise a chargeback or dispute with their bank or card issuer. During a dispute the disputed amount may be held or debited. Merchants may be asked to provide evidence. The outcome is decided by the banks and card networks, not by SHONAX.",
      "Original payment records, refunds and dispute adjustments are never deleted. A refund or chargeback does not erase the original transaction or its receipt.",
    ],
  },
  {
    id: "records-and-receipts",
    title: "Payment records and receipts",
    paragraphs: [
      "SHONAX generates receipts and confirmation documents only from stored, provider-verified payment records. A receipt is available only after a payment reaches a verified outcome.",
      "Payment statuses are distinguished clearly: pending or processing means the outcome is not yet known; successful means the provider verified the charge; failed or cancelled means no successful charge was recorded; refunded, partially refunded and disputed describe later changes to a payment that was already collected.",
      "Merchants remain responsible for their own bookkeeping, tax records and customer communications. A SHONAX receipt is a record of a payment, not a tax invoice unless the merchant issues one.",
    ],
  },
  {
    id: "merchant-responsibilities",
    title: "Merchant responsibilities and acceptable use",
    paragraphs: [
      "You must use SHONAX lawfully and only for legitimate payment collection. You must not use it for fraud, deception, money laundering, terrorism financing, illegal goods or services, or to process payments without the payer's authorisation.",
      "You must respect buyer privacy, collect only the information you actually need through checkout fields, and use buyer data only for the purpose of the payment and your relationship with the buyer.",
      "You must not attempt to bypass authentication, access another merchant's records, interfere with the service, send fraudulent provider notifications, or use the service in a way that damages SHONAX, other users or third parties.",
    ],
  },
  {
    id: "privacy",
    title: "Personal information",
    paragraphs: [
      "Our Privacy Policy explains what personal information SHONAX collects, why, how long it is kept and who it is shared with. It forms part of these terms.",
    ],
  },
  {
    id: "intellectual-property",
    title: "Intellectual property",
    paragraphs: [
      "The SHONAX name, logo, software, design and documentation belong to their respective owners. Your content (for example payment-link titles, descriptions and custom fields) remains yours; you give SHONAX the limited permission needed to store, display and process it to provide the service.",
    ],
  },
  {
    id: "availability",
    title: "Availability, changes and termination",
    paragraphs: [
      "SHONAX can change or suspend features, for example during maintenance or when a payment provider is unavailable. We do not promise uninterrupted or error-free operation.",
      "We may suspend or close an account that violates these terms or creates a legal, security or fraud risk. Where possible, financial records are retained as described in the Privacy Policy.",
    ],
  },
  {
    id: "liability",
    title: "Disclaimers and limitation of liability",
    paragraphs: [
      "The service is provided on an “as available” basis. To the maximum extent permitted by applicable law, SHONAX does not guarantee that a payment will succeed, that a bank or payment provider will be available, or that a dispute will have a particular outcome.",
      "To the maximum extent permitted by applicable law, SHONAX is not liable for indirect or consequential loss, lost profits, or loss caused by a payment provider, bank, card issuer or a party outside our reasonable control. Nothing in these terms excludes liability that cannot lawfully be excluded.",
    ],
  },
  {
    id: "governing-law",
    title: "Governing law and disputes",
    paragraphs: [
      "The governing law and the courts that can hear disputes have not been confirmed for this publication. This section must be completed by the owner with advice from a qualified lawyer before the terms are relied on in production.",
      "Until then, nothing in these terms limits any mandatory consumer protection or other rights that apply where you live.",
    ],
  },
  {
    id: "changes",
    title: "Changes to these terms",
    paragraphs: [
      "We may update these terms as the service changes. The “Last updated” date at the top of the page shows the current version. Material changes will be communicated through the service or by email where appropriate. Continuing to use SHONAX after a change means you accept the updated terms.",
    ],
  },
  {
    id: "contact",
    title: "Contact",
    paragraphs: [
      "For questions about these terms, use the Help & Support page in your SHONAX dashboard. A public support email address is not yet published; it must be added by the owner before these terms are finalised.",
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Terms and Conditions"
      updated="15 December 2026"
      intro={[
        "These terms apply when you use SHONAX: the website, the merchant dashboard, payment links and checkout. Please read them before creating an account, publishing a payment link or paying through SHONAX.",
      ]}
      sections={sections}
      footerNote="This document describes how SHONAX actually operates today. It is not legal advice, and the owner should have it reviewed by a qualified lawyer before publication, especially the entity details, contact route and governing-law section."
    />
  );
}
