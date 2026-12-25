import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/public/legal-page";
import { publicPageMetadata } from "@/lib/seo";

export const metadata: Metadata = publicPageMetadata({
  title: "Privacy Policy",
  ogTitle: "SHONAX Privacy Policy",
  description:
    "SHONAX Privacy Policy: what personal information is collected, why it is collected, how long it is kept and who it is shared with.",
  path: "/privacy",
});

const sections: LegalSection[] = [
  {
    id: "scope",
    title: "Scope of this policy",
    paragraphs: [
      "This policy explains how SHONAX handles personal information when you visit the website, create an account, publish a payment link, pay a merchant or contact support. It covers both merchant users and buyers who pay through a SHONAX payment link.",
      "The registered legal entity name, business address and a public privacy contact are not yet confirmed for publication. Those details must be added by the owner before this policy is finalised.",
    ],
  },
  {
    id: "who-we-are",
    title: "Who we are",
    paragraphs: [
      "SHONAX is a payment collection platform. We provide the payment-link and dashboard software. Payments are processed by Paystack, a licensed payment provider. SHONAX is not a bank and does not hold buyer funds.",
      "For buyer checkout information, the merchant is usually the party that decides what to collect and why; SHONAX processes that information on the merchant's behalf and for its own payment records. For merchant accounts and website visitors, SHONAX decides how the information is used.",
    ],
  },
  {
    id: "information-we-collect",
    title: "Information we collect",
    bullets: [
      "Account information: name, email address, phone number, account type, business name, country and preferences you save in Settings.",
      "Authentication information: session tokens, email-verification state, second-factor status and hashed recovery codes. Passwords are handled by our authentication provider; SHONAX never stores them in readable form.",
      "Payment records: references, amounts, currencies, exchange-rate details, statuses, provider event records, receipts and the masked settlement account details (for example ****1234).",
      "Checkout information: the buyer's name, email and phone as entered, plus the answers to the merchant's custom fields and any files a buyer uploads to a checkout form.",
      "Technical and security data: IP address, user agent, request identifiers, audit-log entries, and notification delivery records.",
      "Communications: messages you send through support and the notifications generated for your account.",
    ],
  },
  {
    id: "how-we-use",
    title: "How we use information",
    bullets: [
      "To create and secure accounts, sign users in and enforce merchant isolation.",
      "To create payment links, prepare checkout, verify payments with the provider and produce receipts from verified records.",
      "To calculate and record the 1% platform commission, the merchant's 99% settlement share, the customer-paid processing fee and any refund or dispute adjustments.",
      "To set up and maintain the merchant's settlement account through Paystack.",
      "To send payment, security, account and buyer-result notifications that you have enabled.",
      "To detect fraud, prevent abuse, troubleshoot errors and meet legal or accounting obligations.",
    ],
  },
  {
    id: "cookies",
    title: "Cookies and local storage",
    paragraphs: [
      "SHONAX uses cookies and similar storage for sign-in sessions, the selected light/dark/system theme and basic preferences. We do not use advertising trackers or sell attention data. Disabling necessary cookies can sign you out or stop preferences from being remembered.",
    ],
  },
  {
    id: "sharing",
    title: "When information is shared",
    bullets: [
      "Paystack: to process checkout, manage the merchant's settlement subaccount, issue refunds and receive provider notifications. Paystack handles card and bank details under its own terms and privacy policy.",
      "Supabase: authentication, database hosting, file storage for checkout uploads and row-level access controls.",
      "Email and hosting providers: transactional email delivery when configured, and the infrastructure that serves the SHONAX website and API.",
      "Merchants and buyers: a buyer's payment result and receipt are available to the buyer through the payment reference; merchants see payments made through their own links. Merchants do not receive a buyer's card details.",
      "Legal and safety: when required by law, to respond to valid requests, or to protect the rights, safety and security of users, SHONAX or the public.",
    ],
    paragraphs: [
      "We do not sell personal information. Payment card numbers and bank passwords are entered on the payment provider's checkout and are not stored by SHONAX. Merchant bank account numbers are stored masked after onboarding; the full value is used once with the provider.",
    ],
  },
  {
    id: "retention",
    title: "How long information is kept",
    paragraphs: [
      "Account and preference information is kept while the account is active. Payment, refund, dispute, commission, settlement and audit records are kept as financial records even after an account is closed, because they are needed for reconciliation, dispute handling and legal or accounting obligations.",
      "Checkout upload files are temporary: by default they expire after 24 hours, and files attached to a payment are retained with that payment's records for as long as the records are needed. Provider event payloads and notification deliveries are retained for reconciliation and support.",
      "When information is no longer needed, it is deleted or de-identified, except where a legal, security or accounting obligation requires longer retention.",
    ],
  },
  {
    id: "security",
    title: "Security",
    paragraphs: [
      "SHONAX uses encrypted connections, server-side secrets, authenticated access, row-level security in the database and owner-scoped queries so one merchant cannot read another merchant's records. Access to financial and administrative data is restricted.",
      "No online service is perfectly secure. If you believe your account, payment or settlement details have been compromised, change your credentials and contact support immediately.",
    ],
  },
  {
    id: "your-choices",
    title: "Your choices and rights",
    paragraphs: [
      "You can review and edit your profile, preferences, notifications and settlement account in the dashboard. You can request a copy of your data, a correction, or deletion of your account through Help & Support.",
      "Some requests are limited: financial records tied to payments, refunds, disputes or settlements cannot be deleted immediately, and a settlement account cannot be removed while payments are still being reconciled. We will explain what is kept and why.",
      "Depending on where you live, you may have additional legal rights over your personal information. We will honour mandatory rights that apply, and this policy does not replace them.",
    ],
  },
  {
    id: "children",
    title: "Children",
    paragraphs: [
      "SHONAX is a business and payment service and is not intended for children. We do not knowingly collect personal information from children. If you believe a child provided information, contact us so it can be removed.",
    ],
  },
  {
    id: "international",
    title: "International processing",
    paragraphs: [
      "Our providers may process or store information in countries other than yours. Where that happens, the providers apply their own safeguards, and SHONAX limits access to what is necessary to run the service.",
    ],
  },
  {
    id: "changes",
    title: "Changes to this policy",
    paragraphs: [
      "We may update this policy as the service or the law changes. The “Last updated” date at the top shows the current version. Material changes will be communicated through the service or by email where appropriate.",
    ],
  },
  {
    id: "contact",
    title: "Contact",
    paragraphs: [
      "For privacy questions or requests, use the Help & Support page in your SHONAX dashboard. A public privacy email address and the operator's registered address are not yet published; they must be confirmed by the owner before this policy is finalised.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Privacy Policy"
      updated="15 December 2026"
      intro={[
        "This policy explains what personal information SHONAX collects, why we collect it, how it is protected and what choices you have. It covers merchants, buyers paying through a payment link and visitors to the website.",
      ]}
      sections={sections}
      footerNote="This policy describes the data SHONAX actually stores today. It is not legal advice; the owner should confirm the entity details, public contact route and any jurisdiction-specific disclosures with a qualified lawyer before publication."
    />
  );
}
