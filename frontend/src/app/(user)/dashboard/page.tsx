import type { Metadata } from "next";
import { Badge, Notice } from "@/components/ui/feedback";
import {
  ActivityIcon,
  CreditCardIcon,
  UsersIcon,
} from "@/components/ui/icons";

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
  { label: "Business profile", status: "Not started", tone: "muted" as const },
  { label: "Payment provider", status: "Not connected", tone: "accent" as const },
  { label: "First payment link", status: "Not created", tone: "muted" as const },
];

export default function DashboardPage() {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/65">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            Overview
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-brand sm:text-3xl">
            Welcome to your workspace.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-ink/65">
            This is the starting point for your SHONAX user workspace. Your
            day-to-day collection work will live here.
          </p>
        </div>
        <Badge tone="neutral">User role</Badge>
      </div>

      <Notice tone="info" title="Foundation preview" className="mt-6">
        Authentication, payment providers and live data are not connected yet.
        These placeholders describe the intended layout without inventing
        transaction figures.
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
              No activity yet
            </p>
            <p className="mt-2 max-w-sm text-xs leading-6 text-ink/70">
              Payment activity will appear here once payment processing is
              connected. No sample transactions have been created.
            </p>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-ink">
              Workspace setup
            </h2>
            <Badge tone="neutral">3 steps</Badge>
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

          <p className="mt-5 border-t border-line pt-4 text-xs leading-5 text-ink/70">
            Setup actions are not available in this foundation build.
          </p>
        </section>
      </div>
    </div>
  );
}
