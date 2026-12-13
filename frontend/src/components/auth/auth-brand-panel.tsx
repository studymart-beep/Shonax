import Image from "next/image";
import type { ReactNode } from "react";
import {
  BarChartIcon,
  BoltIcon,
  CheckIcon,
  ShieldCheckIcon,
} from "@/components/ui/icons";

type PanelContent = {
  title: ReactNode;
  subtitle: string;
  features: { icon: typeof ShieldCheckIcon; label: string }[];
  phoneCaption: string;
};

const CONTENT: Record<"login" | "register", PanelContent> = {
  login: {
    title: (
      <>
        Simple. Secure.
        <br />
        <span className="text-accent">Seamless Payments.</span>
      </>
    ),
    subtitle:
      "Manage your payments with confidence on the trusted SHONAX platform.",
    features: [
      { icon: ShieldCheckIcon, label: "Bank-Grade Security" },
      { icon: BoltIcon, label: "Instant Transactions" },
      { icon: BarChartIcon, label: "Real-Time Insights" },
    ],
    phoneCaption: "Payment Successful!",
  },
  register: {
    title: (
      <>
        Join SHONAX <span className="text-accent">Today</span>
      </>
    ),
    subtitle: "Start accepting payments and managing transactions with ease.",
    features: [
      { icon: BoltIcon, label: "Fast & Secure Setup" },
      { icon: ShieldCheckIcon, label: "Bank-Grade Security" },
      { icon: BarChartIcon, label: "Real-Time Insights" },
    ],
    phoneCaption: "Account Created!",
  },
};

function CoinStack({ coins, className = "" }: { coins: number; className?: string }) {
  return (
    <div className={`flex flex-col-reverse ${className}`} aria-hidden="true">
      {Array.from({ length: coins }).map((_, index) => (
        <span
          key={index}
          className="h-3 w-11 rounded-[50%] border border-[#a86e0a]/70 bg-[radial-gradient(ellipse_at_center,#ffd76e_0%,#f2b63d_55%,#cf8a12_100%)] shadow-sm [&:not(:first-child)]:-mt-1.5"
        />
      ))}
    </div>
  );
}

/**
 * Dark-green brand panel from the approved login/registration references:
 * headline, three feature rows and a code-built phone/card illustration.
 * The illustration is decorative and hidden on the smallest screens.
 */
export function AuthBrandPanel({ variant }: { variant: "login" | "register" }) {
  const content = CONTENT[variant];

  return (
    <section
      aria-labelledby={`auth-panel-title-${variant}`}
      className="relative overflow-hidden rounded-[1.25rem] bg-brand px-6 py-10 text-on-brand shadow-[0_30px_70px_-45px_rgba(11,44,36,0.7)] sm:px-10 sm:py-12"
    >
      {/* Soft glow and orange swoosh, matching the reference artwork */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_75%_20%,rgba(88,168,120,0.35),transparent_55%),radial-gradient(circle_at_15%_90%,rgba(244,119,53,0.22),transparent_50%)]"
      />
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 600 220"
        preserveAspectRatio="none"
        className="pointer-events-none absolute -bottom-6 left-0 h-40 w-full text-accent/80 sm:h-48"
      >
        <path
          d="M0 190 C 160 70 360 30 600 90 L600 220 L0 220 Z"
          fill="currentColor"
          opacity="0.85"
        />
      </svg>

      <div className="relative">
        <h2
          id={`auth-panel-title-${variant}`}
          className="text-3xl font-extrabold leading-[1.12] tracking-tight sm:text-4xl"
        >
          {content.title}
        </h2>
        <p className="mt-4 max-w-md text-base leading-8 text-on-brand/85 sm:text-lg">
          {content.subtitle}
        </p>

        <ul className="mt-8 space-y-4">
          {content.features.map((feature) => {
            const Icon = feature.icon;
            return (
              <li key={feature.label} className="flex items-center gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-on-brand/10 ring-1 ring-white/15">
                  <Icon className="h-5 w-5 text-[#f6b73c]" />
                </span>
                <span className="text-[15px] font-medium text-on-brand/95">
                  {feature.label}
                </span>
              </li>
            );
          })}
        </ul>

        {/* Phone / card / coins illustration (decorative) */}
        <div aria-hidden="true" className="relative mt-10 hidden h-60 sm:block">
          {/* Payment card */}
          <div className="absolute bottom-3 left-[4%] w-44 -rotate-12 rounded-2xl bg-gradient-to-br from-[#166a50] to-[#08301f] p-3.5 shadow-2xl ring-1 ring-white/20 lg:w-52">
            <div className="flex items-start justify-between">
              <span className="h-6 w-8 rounded-md bg-gradient-to-br from-[#f6c453] to-[#cf8a12] ring-1 ring-[#a86e0a]/60" />
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5 text-on-brand/70"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              >
                <path d="M6 8.5a8 8 0 0 1 0 7" />
                <path d="M9.5 6a12 12 0 0 1 0 12" />
                <path d="M13 3.5a16 16 0 0 1 0 17" />
              </svg>
            </div>
            <span className="mt-6 block h-1.5 w-20 rounded-full bg-on-brand/30" />
            <span className="mt-1.5 block h-1.5 w-12 rounded-full bg-on-brand/20" />
          </div>

          {/* Coin stacks */}
          <CoinStack coins={3} className="absolute bottom-0 left-[42%]" />
          <CoinStack coins={5} className="absolute bottom-0 left-[52%]" />

          {/* Phone */}
          <div className="absolute right-[6%] top-0 w-36 rotate-[5deg] rounded-[1.7rem] bg-[#101613] p-1.5 shadow-2xl ring-1 ring-white/20 lg:w-44">
            <div className="rounded-[1.35rem] bg-white px-3 pb-4 pt-3 text-center">
              <span className="mx-auto block h-1.5 w-10 rounded-full bg-ink/80" />
              <Image
                src="/brand/shonax-emblem.png"
                alt=""
                width={512}
                height={512}
                sizes="48px"
                className="mx-auto mt-3 h-10 w-10 object-contain"
              />
              <p className="mt-1 text-sm font-extrabold tracking-[0.08em] text-brand-text">
                SHONAX
              </p>
              <span className="mx-auto mt-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-brand">
                <CheckIcon className="h-5 w-5 text-on-brand" strokeWidth={2.4} />
              </span>
              <p className="mt-2 text-[10px] font-medium text-ink/70">
                {content.phoneCaption}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
