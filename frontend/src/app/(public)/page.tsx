import Link from "next/link";
import type { Metadata } from "next";
import { ROUTES } from "@/lib/routes";
import { Badge, Notice } from "@/components/ui/feedback";
import { buttonClasses } from "@/components/ui/button";
import {
  ArrowRightIcon,
  BuildingIcon,
  CheckIcon,
  LayersIcon,
  LockIcon,
  ShieldCheckIcon,
  UserRoundIcon,
} from "@/components/ui/icons";
import { PoweredByRoyce } from "@/components/brand/logo";

export const metadata: Metadata = {
  title: { absolute: "SHONAX — Payments Made Simple." },
  description:
    "SHONAX is a payment collection platform with a focused workspace for managing collections, customers, and operations.",
};

const trustCards = [
  {
    icon: ShieldCheckIcon,
    title: "Server-side access controls",
    body: "Protected areas resolve the session and required role on the server before rendering.",
  },
  {
    icon: LayersIcon,
    title: "Built for clear operations",
    body: "Collections, customers, and account actions are organized into a focused workspace.",
  },
  {
    icon: BuildingIcon,
    title: "Ready for business use",
    body: "A clean foundation designed to grow with real payment and account workflows.",
  },
];

function WorkspacePreview() {
  return (
    <div className="relative mx-auto w-full max-w-md lg:max-w-none">
      <div
        aria-hidden="true"
        className="absolute -right-8 -top-8 h-40 w-40 rounded-full bg-accent/15 blur-3xl"
      />
      <div className="relative overflow-hidden rounded-[2rem] border border-ink/10 bg-white p-3 shadow-[0_36px_100px_-52px_rgba(16,61,50,0.6)] sm:p-4">
        <div className="rounded-[1.5rem] border border-line bg-ivory/70 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/65">
              <span className="h-2 w-2 rounded-full bg-accent" />
              Workspace overview
            </div>
            <Badge>Simple &amp; clear</Badge>
          </div>

          <div className="mt-5 space-y-3">
            <div className="rounded-2xl border border-line bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                    <UserRoundIcon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Your workspace
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-ink/65">
                      Day-to-day collection operations in one place.
                    </p>
                  </div>
                </div>
                <Badge tone="muted">Ready</Badge>
              </div>
            </div>

            <div className="rounded-2xl bg-brand p-4 text-white">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-accent">
                    <ShieldCheckIcon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">Secure by design</p>
                    <p className="mt-0.5 text-xs leading-5 text-white/65">
                      Access checks happen on the server.
                    </p>
                  </div>
                </div>
                <Badge tone="dark">Protected</Badge>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-brand/10 bg-white px-3.5 py-3 text-xs leading-5 text-ink/65">
            <LockIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
            <p>Built with server-side access controls from the start.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-line bg-ivory">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(244,119,53,0.1),transparent_38%),radial-gradient(circle_at_bottom_left,rgba(16,61,50,0.06),transparent_42%)]"
        />
        <div className="relative mx-auto grid w-full max-w-7xl items-center gap-14 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-28">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-brand/10 bg-white px-3 py-1.5 text-xs font-semibold text-brand shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              Payment collection platform
            </span>

            <h1 className="mt-7 max-w-2xl text-[2.9rem] font-semibold leading-[0.98] tracking-[-0.055em] text-brand sm:text-6xl lg:text-7xl">
              Payments Made Simple<span className="text-accent">.</span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-8 text-ink/70 sm:text-lg">
              SHONAX brings collections, customers and operational oversight
              into one focused platform — built to make everyday payment work
              clear and manageable.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href={ROUTES.signup}
                className={buttonClasses("primary", "lg")}
              >
                Create your account
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
              <Link
                href={ROUTES.login}
                className={buttonClasses("secondary", "lg")}
              >
                Sign in
              </Link>
            </div>

            <div className="mt-7 flex items-start gap-2.5 text-xs leading-5 text-ink/65">
              <LockIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
              <p>
                A focused workspace with server-side access controls prepared
                from the start.
              </p>
            </div>

            <p className="mt-5 text-xs text-ink/65">
              User accounts are secured by Supabase · Payment providers are not
              connected yet.
            </p>
          </div>

          <WorkspacePreview />
        </div>
      </section>

      <section id="platform" className="border-b border-line bg-white py-20 sm:py-24">
        <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-ink/65">
              <span className="h-px w-6 bg-accent" />
              Built for clarity
            </p>
            <h2 className="mt-4 text-3xl font-semibold tracking-[-0.035em] text-brand sm:text-4xl">
              A focused workspace for everyday collections.
            </h2>
            <p className="mt-4 text-base leading-8 text-ink/70">
              SHONAX keeps the essentials clear so you can manage customers,
              collections, and account activity from one professional workspace.
            </p>
          </div>

          <div className="mt-12 grid gap-5 lg:grid-cols-2">
            <article className="flex flex-col rounded-3xl border border-line bg-ivory p-6 sm:p-8">
              <div className="flex items-center justify-between gap-4">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white">
                  <UserRoundIcon className="h-6 w-6" />
                </span>
                <Badge tone="neutral">Your workspace</Badge>
              </div>
              <h3 className="mt-6 text-2xl font-semibold tracking-[-0.02em] text-brand">
                Simple, organized, and ready to grow.
              </h3>
              <p className="mt-3 text-sm leading-7 text-ink/70">
                A clean space for day-to-day collection operations, designed to
                stay clear and out of the way.
              </p>
              <ul className="mt-6 space-y-3">
                {[
                  "Create and share payment links",
                  "Track successful and pending payments",
                  "Manage payment records and download reports",
                ].map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm text-ink/70"
                  >
                    <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                    {item}
                  </li>
                ))}
              </ul>
              <Link
                href={ROUTES.login}
                className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-brand hover:text-brand-strong"
              >
                Sign in to your workspace
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </article>

            <article className="flex flex-col rounded-3xl bg-brand p-6 text-white sm:p-8">
              <div className="flex items-center justify-between gap-4">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-accent">
                  <ShieldCheckIcon className="h-6 w-6" />
                </span>
                <Badge tone="dark">Trusted foundation</Badge>
              </div>
              <h3 className="mt-6 text-2xl font-semibold tracking-[-0.02em]">
                Professional from the ground up.
              </h3>
              <p className="mt-3 text-sm leading-7 text-white/65">
                SHONAX is built with clear structure and server-side controls so
                the platform can grow safely as features are connected.
              </p>
              <ul className="mt-6 space-y-3">
                {[
                  "Collect payments online",
                  "Accept payments from customers without requiring them to register",
                  "Secure, server-side access controls",
                ].map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm text-white/70"
                  >
                    <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    {item}
                  </li>
                ))}
              </ul>
              <Link
                href={ROUTES.signup}
                className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-accent"
              >
                Create your account
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </article>
          </div>
        </div>
      </section>

      <section id="security" className="bg-ivory py-20 sm:py-24">
        <div className="mx-auto grid w-full max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div>
            <p className="flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-ink/65">
              <span className="h-px w-6 bg-accent" />
              Security by design
            </p>
            <h2 className="mt-4 text-3xl font-semibold tracking-[-0.035em] text-brand sm:text-4xl">
              Access control belongs on the server.
            </h2>
            <p className="mt-4 text-base leading-8 text-ink/70">
              The interface should guide people, not protect data. SHONAX&apos;s
              foundation places access checks in protected server-side code and
              treats visual hiding as a design choice — never a security
              control.
            </p>

            <Notice
              tone="info"
              title="Account access is live · payments are not connected yet"
              className="mt-7"
            >
              User accounts use verified Supabase authentication. Payment
              providers are not integrated yet, so no payment is processed or
              claimed as successful from this site.
            </Notice>
          </div>

          <div className="space-y-4">
            {trustCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="flex gap-4 rounded-2xl border border-line bg-white p-5 sm:p-6"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-ink">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-sm leading-7 text-ink/70">
                      {card.body}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-brand py-16 text-white sm:py-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-dot-grid-dark opacity-30"
        />
        <div className="relative mx-auto flex w-full max-w-7xl flex-col gap-8 px-5 sm:px-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
              Start with the foundation
            </p>
            <h2 className="mt-4 text-3xl font-semibold tracking-[-0.035em] sm:text-4xl">
              Ready to build on a clearer platform?
            </h2>
            <p className="mt-4 text-sm leading-7 text-white/70 sm:text-base">
              Create your account and explore the SHONAX workspace. Payment
              providers will be connected when they are approved.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row lg:shrink-0">
            <Link
              href={ROUTES.signup}
              className={buttonClasses("dark", "lg")}
            >
              Create your account
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
            <Link
              href={ROUTES.login}
              className={buttonClasses("darkSecondary", "lg")}
            >
              Sign in
            </Link>
          </div>
        </div>
        <div className="relative mx-auto mt-8 w-full max-w-7xl px-5 sm:px-8">
          <div className="flex flex-col gap-2 border-t border-white/10 pt-6 text-xs text-white/65 sm:flex-row sm:items-center sm:justify-between">
            <p>Payments Made Simple.</p>
            <PoweredByRoyce tone="light" />
          </div>
        </div>
      </section>
    </>
  );
}
