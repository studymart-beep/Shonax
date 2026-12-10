import Link from "next/link";
import type { Metadata } from "next";
import { ROUTES } from "@/lib/routes";
import { Badge, Notice } from "@/components/ui/feedback";
import { buttonClasses } from "@/components/ui/button";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BuildingIcon,
  CheckIcon,
  KeyRoundIcon,
  LayersIcon,
  LockIcon,
  ShieldCheckIcon,
  UserRoundIcon,
} from "@/components/ui/icons";
import { PoweredByRoyce } from "@/components/brand/logo";

export const metadata: Metadata = {
  title: { absolute: "SHONAX — Payments Made Simple." },
  description:
    "SHONAX is a payment collection platform with a bright user workspace and a separate, role-protected admin console.",
};

const accessCards = [
  {
    icon: ShieldCheckIcon,
    title: "Server-side role guards",
    body: "Protected user and admin layouts resolve the session and required role on the server before rendering.",
  },
  {
    icon: LayersIcon,
    title: "Separate admin access",
    body: "The admin console has its own sign-in route and layout. It is not a hidden page inside the user app.",
  },
  {
    icon: BuildingIcon,
    title: "User-only public sign-up",
    body: "The shared registration policy always assigns the user role. Administrator accounts are provisioned separately.",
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
              Workspace access
            </div>
            <Badge>Role-aware</Badge>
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
                      User workspace
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-ink/65">
                      Day-to-day collection operations.
                    </p>
                  </div>
                </div>
                <Badge tone="muted">User</Badge>
              </div>
            </div>

            <div className="rounded-2xl bg-brand p-4 text-white">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-accent">
                    <KeyRoundIcon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">Admin console</p>
                    <p className="mt-0.5 text-xs leading-5 text-white/65">
                      Oversight and platform controls.
                    </p>
                  </div>
                </div>
                <Badge tone="dark">Admin</Badge>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-brand/10 bg-white px-3.5 py-3 text-xs leading-5 text-ink/65">
            <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
            <p>Role checks are enforced on the server, not by hiding buttons.</p>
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
              into one focused platform — with a bright user workspace and a
              separate admin console built for control.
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
                Separate user and admin experiences, with server-side role
                checks prepared from the start.
              </p>
            </div>

            <p className="mt-5 text-xs text-ink/65">
              Foundation preview · Authentication and payment providers are not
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
              Built as two clear experiences
            </p>
            <h2 className="mt-4 text-3xl font-semibold tracking-[-0.035em] text-brand sm:text-4xl">
              One platform. Two focused workspaces.
            </h2>
            <p className="mt-4 text-base leading-8 text-ink/70">
              Everyday collection work and administrative oversight have
              different needs. SHONAX keeps them separate while sharing one
              backend foundation.
            </p>
          </div>

          <div className="mt-12 grid gap-5 lg:grid-cols-2">
            <article className="flex flex-col rounded-3xl border border-line bg-ivory p-6 sm:p-8">
              <div className="flex items-center justify-between gap-4">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white">
                  <UserRoundIcon className="h-6 w-6" />
                </span>
                <Badge tone="neutral">User frontend</Badge>
              </div>
              <h3 className="mt-6 text-2xl font-semibold tracking-[-0.02em] text-brand">
                A bright, focused workspace.
              </h3>
              <p className="mt-3 text-sm leading-7 text-ink/70">
                A clean space for day-to-day collection operations, designed to
                stay clear and out of the way.
              </p>
              <ul className="mt-6 space-y-3">
                {[
                  "Simple, mobile-first navigation",
                  "Clean overview and empty states",
                  "Separate sign-in from the admin console",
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

            <article className="flex flex-col rounded-3xl bg-night p-6 text-white ring-1 ring-inset ring-white/5 sm:p-8">
              <div className="flex items-center justify-between gap-4">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-accent">
                  <KeyRoundIcon className="h-6 w-6" />
                </span>
                <Badge tone="dark">Admin frontend</Badge>
              </div>
              <h3 className="mt-6 text-2xl font-semibold tracking-[-0.02em]">
                A darker command centre.
              </h3>
              <p className="mt-3 text-sm leading-7 text-white/65">
                A completely separate admin experience with its own identity,
                sign-in and operational layout.
              </p>
              <ul className="mt-6 space-y-3">
                {[
                  "Dedicated admin sign-in route",
                  "Independent layout and navigation",
                  "Server-enforced admin access",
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
                href={ROUTES.adminLogin}
                className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-accent"
              >
                Open admin sign in
                <ArrowUpRightIcon className="h-4 w-4" />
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
              foundation places role checks in protected layouts and treats
              hiding a page or button as a design choice — never a security
              control.
            </p>

            <Notice
              tone="warning"
              title="Authentication is not connected yet"
              className="mt-7"
            >
              This is a frontend foundation. Protected layouts fail closed in
              production until a real identity provider is connected. Payment
              providers are also not integrated.
            </Notice>
          </div>

          <div className="space-y-4">
            {accessCards.map((card) => {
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
              Explore the public site, user workspace and admin console. Connect
              authentication and payment providers when they are ready.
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
            <p>Public registration is for user accounts only.</p>
            <PoweredByRoyce tone="light" />
          </div>
        </div>
      </section>
    </>
  );
}
