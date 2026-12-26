import Link from "next/link";
import type { Metadata } from "next";
import { publicPageMetadata } from "@/lib/seo";
import { ROUTES } from "@/lib/routes";
import {
  ArrowRightIcon,
  BarChartIcon,
  ChevronDownIcon,
  GlobeIcon,
  LinkIcon,
  LockIcon,
} from "@/components/ui/icons";

export const metadata: Metadata = publicPageMetadata({
  title: "Custom Payment Forms — Configure and Activate",
  ogTitle: "SHONAX Custom Forms",
  description:
    "Build custom payment forms for your business. Accept NGN payments, configure fields, and track payment records. Merchant verification required before activating payment processing.",
  path: "/custom-forms",
});

const faqs = [
  {
    question: "What form fields can I configure?",
    answer:
      "You can add text inputs, number fields, email fields, dropdown selections, and hidden fields for your payment link integration. Each field can be marked as required or optional.",
  },
  {
    question: "Do forms support NGN currency?",
    answer:
      "Yes. All custom payment forms accept Nigerian Naira (NGN). The currency is set at the form level and cannot be changed per-submission.",
  },
  {
    question: "Can customers pay without a SHONAX account?",
    answer:
      "Yes. Customers complete payment through a hosted checkout page. They do not need to create a SHONAX account to pay.",
  },
  {
    question: "How long does merchant verification take?",
    answer:
      "Merchant verification duration varies based on documentation completeness. Once verified, online payment processing is activated automatically.",
  },
];

const features = [
  {
    icon: LinkIcon,
    title: "Form Builder",
    body: "Configure form fields with a simple interface. Add required fields, optional fields, and validation rules.",
  },
  {
    icon: GlobeIcon,
    title: "NGN Currency Support",
    body: "All forms accept Nigerian Naira payments. The currency is set at the form level and applies to all submissions.",
  },
  {
    icon: LockIcon,
    title: "Secure Checkout",
    body: "Payments are processed through encrypted connections and verified provider notifications. Customer data is protected through authenticated access.",
  },
  {
    icon: BarChartIcon,
    title: "Payment Records",
    body: "Track every form submission. View payment statuses (pending, processing, successful, failed, refunded, disputed) in your dashboard.",
  },
];

export default function CustomFormsPage() {
  return (
    <>
      <section
        id="custom-forms"
        className="scroll-mt-24 bg-white py-16 sm:py-20"
      >
        <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
            <nav aria-label="breadcrumb" className="flex items-center gap-2">
              <ol className="flex items-center gap-2 text-sm text-ink/70">
                <li className="flex items-center gap-1">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-brand">
                    <span className="sr-only">breadcrumb item</span>
                  </span>
                </li>
                <li className="flex items-center gap-1">
                  <Link href="/" className="hover:text-brand transition-colors">
                    Home
                  </Link>
                </li>
                <li className="items-center gap-1">
                  <span className="font-semibold text-brand">Custom Forms</span>
                </li>
              </ol>
            </nav>
          </div>

          <div className="mt-8 space-y-6">
            <div className="rounded-2xl border border-line/70 bg-white p-6 shadow-[0_14px_35px_-24px_rgba(16,61,50,0.4)]">
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-brand sm:text-3xl">
                Build Custom Payment Forms for Your Business
              </h1>
              <p className="mt-2 text-sm leading-6 text-ink/70">
                Configure form fields, accept NGN payments, and track payment records. Merchant verification is required before activating payment processing.
              </p>
            </div>

            <div className="space-y-4">
              {features.map((feature) => {
                const Icon = feature.icon;
                return (
                  <article
                    key={feature.title}
                    className="flex items-start gap-3 rounded-2xl bg-white p-5 shadow-[0_14px_35px_-22px_rgba(16,61,50,0.35)] ring-1 ring-line/70 transition-shadow hover:shadow-[0_22px_45px_-22px_rgba(16,61,50,0.45)]"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#dff0e2] fixed-light text-brand-text">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="mt-1 text-base font-bold tracking-tight text-ink">
                        {feature.title}
                      </h2>
                      <p className="mt-1 text-sm leading-6 text-ink/70">
                        {feature.body}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="mt-8">
              <FAQs faqs={faqs} />
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="bg-[#fbf8ee] py-12 sm:py-16">
        <div className="mx-auto w-full max-w-2xl px-5 text-center">
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-brand sm:text-3xl">
            Build Your Form Today
          </h2>
          <p className="mt-2 text-sm leading-7 text-ink/70">
            Configure your first payment form and start accepting NGN payments.
          </p>
          <div className="mt-6">
            <Link
              href={ROUTES.signup}
              className={
                "inline-flex items-center justify-center gap-2 rounded-full bg-accent px-6 text-sm font-semibold text-on-brand shadow-[0_12px_24px_-12px_rgba(244,119,53,0.8)] transition-colors hover:bg-accent-strong"
              }
            >
              Create Your Account
              <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/custom-forms"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-line/15 bg-white text-brand-text hover:border-brand/30 hover:bg-brand-soft/60 py-3 px-5 text-sm font-medium transition-colors"
            >
              Create Form (Guest Checkout)
            </Link>
          </div>
          <p className="mt-4 text-xs text-ink/70 sm:text-sm">
            Merchant verification required. NGN only.
          </p>
          <p className="mt-3 text-sm text-ink/70">
            Related:{" "}
            <Link href="/payment-links" className="font-semibold text-brand-text underline underline-offset-4 hover:text-brand">Payment links</Link>
            {" · "}
            <Link href="/small-business-payment-links" className="font-semibold text-brand-text underline underline-offset-4 hover:text-brand">Payment links for small businesses</Link>
            {" · "}
            <Link href="/online-payment-collection" className="font-semibold text-brand-text underline underline-offset-4 hover:text-brand">Collecting payments online in Nigeria</Link>
            {" · "}
            <Link href="/blog/create-payment-link" className="font-semibold text-brand-text underline underline-offset-4 hover:text-brand">How to create a payment link in Nigeria</Link>
          </p>
        </div>
      </section>
    </>
  );
}

type Faq = { question: string; answer: string };

function FAQs({ faqs }: { faqs: Faq[] }) {
  return (
    <div className="space-y-3.5">
      {faqs.map((faq, index) => (
        <details
          key={faq.question}
          open={index === 0}
          className="group rounded-2xl bg-white shadow-[0_12px_30px_-22px_rgba(16,61,50,0.35)] ring-1 ring-line/70"
        >
          <summary
            className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left text-[0.95rem] font-semibold text-ink transition-colors hover:text-brand-text sm:px-6 sm:text-base [&::-webkit-details-marker]:hidden"
          >
            {faq.question}
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-text transition-transform duration-200 group-open:rotate-180"
            >
              <ChevronDownIcon className="h-4 w-4" />
            </span>
          </summary>
          <p className="px-5 pb-5 text-sm leading-7 text-ink/70 sm:px-6 sm:text-[0.95rem]">
            {faq.answer}
          </p>
        </details>
      ))}
    </div>
  );
}