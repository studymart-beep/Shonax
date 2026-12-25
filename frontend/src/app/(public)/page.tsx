import Link from "next/link";
import type { Metadata } from "next";
import { ROUTES } from "@/lib/routes";
import { buttonClasses } from "@/components/ui/button";
import {
  ArrowRightIcon,
  BarChartIcon,
  BoltIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ClipboardListIcon,
  DownloadIcon,
  GlobeIcon,
  LinkIcon,
  LockIcon,
  PlayIcon,
  ShareIcon,
  ShieldCheckIcon,
  UserRoundIcon,
} from "@/components/ui/icons";
import { DashboardPreview } from "@/components/public/dashboard-preview";
import { DownloadOptions } from "@/components/public/download-options";
import { getHomeStructuredData, publicPageMetadata } from "@/lib/seo";

export const metadata: Metadata = publicPageMetadata({
  title: "Payment Links & Online Payment Collection in Nigeria",
  ogTitle: "SHONAX — Payment Links & Online Payment Collection in Nigeria",
  description:
    "Create payment links and custom payment forms, accept payments online in Nigeria in Naira, and track payment records with SHONAX.",
  path: "/",
});

const structuredDataJson = JSON.stringify(getHomeStructuredData()).replace(
  /</g,
  "\\u003c",
);

const features = [
  {
    icon: LinkIcon,
    title: "Payment Links",
    body: "Create and share payment links in seconds.",
  },
  {
    icon: ClipboardListIcon,
    title: "Custom Forms",
    body: "Build tailored forms for your customers.",
  },
  {
    icon: GlobeIcon,
    title: "Naira Payments",
    body: "Accept payments in Nigerian Naira.",
  },
  {
    icon: LockIcon,
    title: "Bank-Level Security",
    body: "Your data and payments are always protected.",
  },
  {
    icon: BarChartIcon,
    title: "Real-Time Analytics",
    body: "Track performance with detailed insights.",
  },
];

const steps = [
  {
    icon: UserRoundIcon,
    title: "Create Your Account",
    body: "Sign up in minutes and set up your payment page.",
  },
  {
    icon: ShareIcon,
    title: "Share Your Link",
    body: "Share your payment link with customers.",
  },
  {
    icon: CheckIcon,
    title: "Get Paid",
    body: "Receive payments securely and track your results.",
  },
];

const faqs = [
  {
    question: "How does SHONAX work?",
    answer:
      "Create your SHONAX account, set up a payment link or custom form in your dashboard, and share the link with your customers. They open the link and complete payment through a guest checkout — no SHONAX account is needed on their side.",
  },
  {
    question: "Can I accept live payments today?",
    answer:
      "Your account, payment links and custom forms can be set up today. Online payments are available once your account verification is complete — no payment is processed or marked successful until it has been confirmed.",
  },
  {
    question: "Which currencies does SHONAX support?",
    answer:
      "SHONAX processes payments in Nigerian Naira (NGN). Amounts are shown in Naira (₦), and the amount is always confirmed on the payment page before your customer pays.",
  },
  {
    question: "How is my account and data protected?",
    answer:
      "Your account is protected with secure sign-in and two-step verification, and only you can access your own records. Connections are encrypted throughout.",
  },
  {
    question: "Do my customers need to register to pay?",
    answer:
      "No. Customers pay through guest checkout on your payment link, so they can complete payment quickly without creating an account.",
  },
  {
    question: "What can I manage from my dashboard?",
    answer:
      "Payment links, custom forms, customers, transactions and real-time analytics — everything is organized in one focused workspace so you can follow every payment from creation to completion.",
  },
];

function SectionEyebrow({ label }: { label: string }) {
  return (
    <p className="flex items-center justify-center gap-3 text-sm font-semibold text-brand-text sm:text-base">
      <span aria-hidden="true" className="h-0.5 w-8 rounded-full bg-accent sm:w-12" />
      {label}
      <span aria-hidden="true" className="h-0.5 w-8 rounded-full bg-accent sm:w-12" />
    </p>
  );
}

const heroTrust = [
  { icon: ShieldCheckIcon, label: "Secure & Reliable" },
  { icon: BoltIcon, label: "Instant Setup" },
  { icon: BarChartIcon, label: "Real-Time Analytics" },
];

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: structuredDataJson }}
      />
      {/* ---------- Hero ---------- */}
      <section className="relative overflow-hidden bg-[linear-gradient(180deg,#fdfbf2_0%,#faf6e9_72%,#f8f7f2_100%)]">
        {/* Decorative shapes, matching the reference artwork */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-44 -top-64 h-[30rem] w-[30rem] rounded-full bg-brand sm:-right-32"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 top-[42%] hidden h-72 w-72 rounded-full bg-accent lg:block"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-40 bottom-24 h-48 w-48 rounded-full bg-[#e4efe0] fixed-light"
        />
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 1440 90"
          preserveAspectRatio="none"
          className="pointer-events-none absolute bottom-0 left-0 h-14 w-full text-[#e6f0e1] sm:h-20"
        >
          <path
            d="M0 52 C 320 108 760 -12 1080 38 C 1240 62 1360 66 1440 40 L1440 90 L0 90 Z"
            fill="currentColor"
          />
        </svg>

        <div className="relative mx-auto grid w-full max-w-7xl items-center gap-14 px-5 pb-24 pt-12 sm:px-8 sm:pb-28 sm:pt-16 lg:grid-cols-[1.02fr_0.98fr] lg:gap-12 lg:pb-32 lg:pt-20">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#dcebd9] fixed-light px-4 py-2 text-xs font-semibold text-brand-text shadow-sm sm:text-sm">
              <BoltIcon className="h-4 w-4 text-accent" />
              Smart Payment Solutions
            </span>

            <div className="relative mt-6">
              <h1 className="text-[2.75rem] font-extrabold leading-[1.04] tracking-tight text-brand-text sm:text-6xl lg:text-[4.35rem]">
                Collect Payments
                <span className="block">
                  with <span className="text-accent">Ease.</span>
                </span>
              </h1>
              <svg
                aria-hidden="true"
                focusable="false"
                viewBox="0 0 24 24"
                className="absolute -top-3 right-2 hidden h-8 w-8 text-accent sm:block lg:right-auto lg:left-[19rem] lg:top-24"
              >
                <path
                  d="M12 1c1.2 5.8 3.4 8 10 10-6.6 2-8.8 4.2-10 10-1.2-5.8-3.4-8-10-10 6.6-2 8.8-4.2 10-10Z"
                  fill="currentColor"
                />
              </svg>
            </div>

            <p className="mt-5 max-w-md text-base leading-8 text-ink/75 sm:text-lg">
              Create payment links, build custom forms, accept payments
              securely, and grow your business with SHONAX.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link
                href={ROUTES.signup}
                className={`${buttonClasses("primary", "lg")} shadow-[0_18px_35px_-16px_rgba(16,61,50,0.65)]`}
              >
                Create Your Payment Link
                <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href={ROUTES.download}
                className={buttonClasses("secondary", "lg")}
              >
                <DownloadIcon className="h-4 w-4 text-brand-text" />
                Download the App
              </Link>
              <a
                href="#how-it-works"
                className={buttonClasses("secondary", "lg")}
              >
                <PlayIcon className="h-4 w-4 text-brand-text" />
                See How It Works
              </a>
            </div>

            <ul className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              {heroTrust.map((item) => {
                const Icon = item.icon;
                return (
                  <li
                    key={item.label}
                    className="flex items-center gap-2 text-sm font-semibold text-ink/80"
                  >
                    <Icon
                      className={`h-5 w-5 ${
                        item.label === "Instant Setup"
                          ? "text-accent"
                          : "text-brand-text"
                      }`}
                    />
                    {item.label}
                  </li>
                );
              })}
            </ul>

            <p className="mt-6 flex max-w-md items-start gap-2 text-xs leading-5 text-ink/60">
              <LockIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-text/70" />
              Accounts are available now — online payment processing
              opens once your verification is complete.
            </p>
          </div>

          <div className="pb-8 pt-2 lg:pb-10">
            <DashboardPreview />
          </div>
        </div>
      </section>

      {/* ---------- Native apps ---------- */}
      <section id="download" className="scroll-mt-24 bg-[#f8f7f2] fixed-light py-16 sm:py-20">
        <div className="mx-auto w-full max-w-5xl px-5 sm:px-8">
          <SectionEyebrow label="SHONAX Mobile" />
          <h2 className="mx-auto mt-3 max-w-2xl text-center text-3xl font-extrabold tracking-tight text-brand-text sm:text-4xl">
            Your payment workspace, wherever you are.
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-sm leading-7 text-ink/65">
            The native app uses the same secure SHONAX APIs as the dashboard.
            Download links appear only when a verified release is available.
          </p>
          <div className="mx-auto mt-9 max-w-3xl">
            <DownloadOptions compact />
          </div>
          <div className="mt-8 text-center">
            <Link href={ROUTES.download} className="text-sm font-semibold text-brand-text underline underline-offset-4">
              View all download options
            </Link>
          </div>
        </div>
      </section>

      {/* ---------- Features ---------- */}
      <section id="features" className="scroll-mt-24 bg-[#fbf8ee] fixed-light py-16 sm:py-20">
        <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
          <SectionEyebrow label="Powerful Features" />
          <h2 className="mx-auto mt-3 max-w-2xl text-center text-3xl font-extrabold tracking-tight text-brand-text sm:text-4xl">
            Everything You Need to Collect Payments
          </h2>

          <div className="mt-11 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <article
                  key={feature.title}
                  className="group rounded-3xl bg-white p-6 text-center shadow-[0_14px_35px_-22px_rgba(16,61,50,0.35)] ring-1 ring-line/70 transition-shadow hover:shadow-[0_22px_45px_-22px_rgba(16,61,50,0.45)]"
                >
                  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#dff0e2] fixed-light text-brand-text transition-colors group-hover:bg-brand group-hover:text-on-brand">
                    <Icon className="h-6 w-6" />
                  </span>
                  <h3 className="mt-4 text-base font-bold tracking-tight text-ink">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-ink/65">
                    {feature.body}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section
        id="how-it-works"
        className="scroll-mt-24 bg-[#fbf8ee] fixed-light pb-20 pt-4 sm:pb-24"
      >
        <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
          <SectionEyebrow label="How It Works" />
          <h2 className="mt-3 text-center text-3xl font-extrabold tracking-tight text-brand-text sm:text-4xl">
            Get Started in 3 Simple Steps
          </h2>

          <ol className="mt-12 flex flex-col items-center gap-8 lg:flex-row lg:items-center lg:justify-center lg:gap-6">
            {steps.map((step, index) => {
              const Icon = step.icon;
              return (
                <li key={step.title} className="contents">
                  <div className="flex w-full max-w-sm items-center gap-4 lg:max-w-xs">
                    <span className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-[#fbf3d3] fixed-light text-brand-text sm:h-24 sm:w-24">
                      <Icon className="h-9 w-9 sm:h-11 sm:w-11" strokeWidth={1.6} />
                      <span
                        aria-hidden="true"
                        className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full bg-brand text-xs font-bold text-on-brand shadow-md"
                      >
                        {index + 1}
                      </span>
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold tracking-tight text-ink sm:text-lg">
                        <span className="sr-only">Step {index + 1}: </span>
                        {step.title}
                      </h3>
                      <p className="mt-1 text-sm leading-6 text-ink/65">
                        {step.body}
                      </p>
                    </div>
                  </div>
                  {index < steps.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 rotate-90 items-center justify-center rounded-full text-brand-text/60 lg:rotate-0"
                    >
                      <ChevronRightIcon className="h-6 w-6" strokeWidth={2.2} />
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>

          <div className="mt-12 flex justify-center">
            <Link
              href={ROUTES.signup}
              className={`${buttonClasses("primary", "lg")} shadow-[0_18px_35px_-16px_rgba(16,61,50,0.65)]`}
            >
              Create Your Account
              <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* ---------- FAQ ---------- */}
      <section id="faq" className="scroll-mt-24 bg-[#fbf8ee] fixed-light pb-20 sm:pb-24">
        <div className="mx-auto w-full max-w-3xl px-5 sm:px-8">
          <SectionEyebrow label="Frequently Asked Questions" />
          <h2 className="mt-3 text-center text-3xl font-extrabold tracking-tight text-brand-text sm:text-4xl">
            Questions, Answered
          </h2>

          <div className="mt-10 space-y-3.5">
            {faqs.map((faq, index) => (
              <details
                key={faq.question}
                open={index === 0}
                className="group rounded-2xl bg-white shadow-[0_12px_30px_-22px_rgba(16,61,50,0.35)] ring-1 ring-line/70"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left text-[0.95rem] font-semibold text-ink transition-colors hover:text-brand-text sm:px-6 sm:text-base [&::-webkit-details-marker]:hidden">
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

          <p className="mt-8 text-center text-sm text-ink/60">
            Already have an account?{" "}
            <Link
              href={ROUTES.login}
              className="font-semibold text-brand-text underline-offset-4 hover:underline"
            >
              Log in to your dashboard
            </Link>
            .
          </p>
        </div>
      </section>
    </>
  );
}
