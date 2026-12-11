import type { Metadata } from "next";
import { Badge, Notice } from "@/components/ui/feedback";
import {
  ActivityIcon,
  CreditCardIcon,
  UserRoundIcon,
  UsersIcon,
} from "@/components/ui/icons";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { getVerifiedUser } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Overview",
  description: "Your SHONAX workspace overview.",
};

const metrics = [
  {
    label: "Collected",
    note: "No payment data connected",
    icon: CreditCardIcon,
  },
  {
    label: "Pending",
    note: "No payment data connected",
    icon: ActivityIcon,
  },
  {
    label: "Customers",
    note: "No customer records yet",
    icon: UsersIcon,
  },
];

const setupItems = [
  { label: "Email verification", status: "Complete", tone: "neutral" as const },
  { label: "Business profile", status: "Basic profile saved", tone: "neutral" as const },
  { label: "Payment provider", status: "Not connected", tone: "accent" as const },
  { label: "First payment link", status: "Not created", tone: "muted" as const },
];

export default async function DashboardPage() {
  const user = await getVerifiedUser();
  const profile = await getCurrentProfile();
  const displayName =
    profile?.full_name ||
    (typeof user?.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : null) ||
    user?.email?.split("@")[0] ||
    "there";

  const accountType = profile?.account_type ?? "individual";

  return (
    <div className="mx-auto w-full max-w-6xl">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/65">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            Overview
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-brand sm:text-3xl">
            Welcome, {displayName}.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-ink/65">
            Your account is verified and your SHONAX workspace is ready. Payment
            tools will appear here as they are connected.
          </p>
        </div>
        <Badge tone="neutral">Verified user</Badge>
      </div>

      <Notice tone="info" title="Authentication connected · payment tools pending" className="mt-6">
        Your Supabase account and profile are active. Payment providers and live
        payment records are not connected yet, so no transaction figures are shown.
      </Notice>

      <section aria-labelledby="metrics-heading" className="mt-8">
        <h2 id="metrics-heading" className="sr-only">
          Workspace metrics
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {metrics.map((metric) => {
            const Icon = metric.icon;
            return (
              <div
                key={metric.label}
                className="rounded-2xl border border-line bg-white p-5"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-ink/65">
                    {metric.label}
                  </p>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p
                  className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-brand"
                  aria-label="No data"
                >
                  &mdash;
                </p>
                <p className="mt-1 text-xs text-ink/70">{metric.note}</p>
              </div>
            );
          })}
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Recent activity
              </h2>
              <p className="mt-1 text-xs text-ink/70">
                Collections and account events will appear here.
              </p>
            </div>
            <Badge tone="muted">Empty</Badge>
          </div>

          <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-ivory/60 px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-brand shadow-sm ring-1 ring-line">
              <ActivityIcon className="h-5 w-5" />
            </span>
            <p className="mt-4 text-sm font-semibold text-ink">
              No payment activity yet
            </p>
            <p className="mt-2 max-w-sm text-xs leading-6 text-ink/70">
              Payment activity will appear here once payment processing is
              connected and verified. No sample transactions have been created.
            </p>
          </div>
        </section>

        <div className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-ink">Your profile</h2>
              <Badge tone="neutral">
                {accountType === "business" ? "Business" : "Individual"}
              </Badge>
            </div>

            <dl className="mt-5 space-y-4 text-sm">
              <div className="flex items-start justify-between gap-4">
                <dt className="text-ink/60">Name</dt>
                <dd className="text-right font-medium text-ink">
                  {profile?.full_name ?? displayName}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="text-ink/60">Email</dt>
                <dd className="max-w-[60%] break-all text-right font-medium text-ink">
                  {profile?.email ?? user?.email ?? "—"}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="text-ink/60">Phone</dt>
                <dd className="text-right font-medium text-ink">
                  {profile?.phone ?? "—"}
                </dd>
              </div>
              {accountType === "business" ? (
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-ink/60">Business</dt>
                  <dd className="text-right font-medium text-ink">
                    {profile?.business_name ?? "—"}
                  </dd>
                </div>
              ) : null}
            </dl>

            {!profile ? (
              <div className="mt-5 rounded-2xl border border-accent/25 bg-accent/[0.07] px-3.5 py-3 text-xs leading-5 text-ink/70">
                Your auth account is active, but the profile row could not be
                loaded. Confirm the Supabase migration has been applied.
              </div>
            ) : null}
          </section>

          <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-ink">
                Workspace setup
              </h2>
              <Badge tone="neutral">4 steps</Badge>
            </div>

            <ul className="mt-5 space-y-3">
              {setupItems.map((item, index) => (
                <li
                  key={item.label}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line bg-ivory/50 px-3.5 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-semibold text-ink/70 ring-1 ring-line">
                      {index + 1}
                    </span>
                    <span className="truncate text-sm font-medium text-ink/70">
                      {item.label}
                    </span>
                  </div>
                  <Badge tone={item.tone}>{item.status}</Badge>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-line bg-white px-4 py-3 text-xs leading-5 text-ink/60">
        <UserRoundIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
        <p>
          Only your own profile and records are accessible to this account. Row
          Level Security on the shared Supabase project enforces this access.
        </p>
      </div>
    </div>
  );
}
