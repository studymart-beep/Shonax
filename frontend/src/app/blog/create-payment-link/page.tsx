import Link from "next/link";
import type { Metadata } from "next";
import { publicPageMetadata } from "@/lib/seo";

export const metadata: Metadata = publicPageMetadata({
  title: "How to Create a Payment Link in Nigeria — Step-by-Step",
  ogTitle: "How to Create a Payment Link in Nigeria",
  description:
    "Step-by-step: create a payment link in Nigeria, accept NGN payments, complete merchant verification, and track your payment records.",
  path: "/blog/create-payment-link",
});

const faqs = [
  {
    question: "What are the prerequisites to create a link?",
    answer:
      "You need a SHONAX account, merchant verification completed, and the amount and description for your payment link.",
  },
  {
    question: "How do I configure NGN on my link?",
    answer:
      "When creating a payment link, select Nigerian Naira (NGN) as the currency. Amounts are shown in Naira (NGN), and the amount is always confirmed on the payment page before your customer pays.",
  },
  {
    question: "How do I track my payment after it's made?",
    answer:
      "Payment records are available in your dashboard. View payment references, amounts, currencies, statuses (pending, processing, successful, failed, refunded, disputed), and transaction histories for reconciliation and support.",
  },
  {
    question: "Why is merchant verification required?",
    answer:
      "Merchant verification is required before activating online payment processing. Submit business details and documentation through the dashboard. The verification duration varies based on documentation completeness.",
  },
  {
    question: "What payment statuses will I see?",
    answer:
      "You will see pending, processing, successful, failed, refunded, and disputed payment statuses. These statuses distinguish whether the outcome is known, the charge was verified, or a later change was made to a collected payment.",
  },
];

export default function CreatePaymentLinkPage() {
  return (
    <>
    <section
      id="create-payment-link"
      className="max-w-2xl mx-auto py-16 sm:py-20"
    >
      <div className="bg-white p-6 shadow-[0_14px_35px_-24px_rgba(16,61,50,0.4)] rounded-xl">
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-brand">
          How to Create a Payment Link in Nigeria
        </h1>
        <p className="mt-3 text-sm leading-7 text-ink/70">
          Step-by-step: create a payment link in Nigeria, accept NGN payments, complete merchant verification, and track your payment records.
        </p>

        <h2 className="sr-only">Step-by-step instructions</h2>
        <ol className="mt-6 space-y-4">
          <li>
            <h3 className="font-bold text-lg tracking-tight text-brand">
              Merchant Registration & Verification
            </h3>
            <p>
              Log in to your SHONAX dashboard and complete merchant verification by submitting business details and documentation. Once verified, online payment processing is activated.
            </p>
          </li>
          <li>
            <h3 className="font-bold text-lg tracking-tight text-brand">
              Step-by-Step: Create a Payment Link
            </h3>
            <p>
              1. Log in to your SHONAX dashboard. 2. Go to Payment Links. 3. Click Create Payment Link. 4. Enter your amount in NGN, add a description, and configure any optional fields. 5. Share the link with your customers. They complete payment through a hosted checkout page without creating a SHONAX account.
            </p>
          </li>
          <li>
            <h3 className="font-bold text-lg tracking-tight text-brand">
              NGN Configuration
            </h3>
            <p>
              When setting up your payment link, select Nigerian Naira (NGN) as the currency. Amounts are shown in Naira (NGN), and the amount is always confirmed on the payment page before your customer pays.
            </p>
          </li>
          <li>
            <h3 className="font-bold text-lg tracking-tight text-brand">
              Share & Collect
            </h3>
            <p>
              Share the payment link with your customers. They complete payment immediately without signing up. Payments are processed through encrypted connections and verified provider notifications.
            </p>
          </li>
          <li>
            <h3 className="font-bold text-lg tracking-tight text-brand">
              Track Your Payment
            </h3>
            <p>
              After a payment is made, view the status (pending, processing, successful, failed, refunded, disputed) in your dashboard. Payment records are kept for reconciliation and support.
            </p>
          </li>
        </ol>
      </div>
    </section>

    <footer className="mx-auto max-w-2xl px-5 pb-6">
        <p className="text-sm leading-5 text-ink/70">
          Step-by-step: create a payment link in Nigeria, accept NGN payments, complete merchant verification, and track your payment records.
        </p>
      </footer>

    <section className="mx-auto max-w-2xl px-5 pb-16">
      <div className="rounded-xl bg-white p-6 shadow-[0_14px_35px_-24px_rgba(16,61,50,0.4)]">
        <h2 className="text-xl font-bold tracking-tight text-brand">Frequently Asked Questions</h2>
        <div className="mt-4 space-y-4">
          {faqs.map((faq) => (
            <div key={faq.question}>
              <h3 className="font-semibold text-ink">{faq.question}</h3>
              <p className="mt-1 text-sm leading-6 text-ink/70">{faq.answer}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-sm">
          <Link href="/payment-links" className="font-semibold text-brand underline">Learn about SHONAX payment links</Link>
          {" · "}
          <Link href="/custom-forms" className="font-semibold text-brand underline">Custom payment forms</Link>
          {" · "}
          <Link href="/online-payment-collection" className="font-semibold text-brand underline">Collecting payments online in Nigeria</Link>
        </p>
      </div>
    </section>
    </>
  );
}