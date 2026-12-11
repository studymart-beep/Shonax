import type { Metadata } from "next";
import { Badge, Notice } from "@/components/ui/feedback";
import {
  ActivityIcon,
  BuildingIcon,
  CreditCardIcon,
  KeyRoundIcon,
  LockIcon,
  ShieldCheckIcon,
  UserRoundIcon,
  UsersIcon,
} from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Operations overview",
  description: "SHONAX admin operations overview.",
};

const statusCards = [
  {
    label: "Server access guard",
    value: "In place",
    note: "requireRole('admin') runs before this layout renders.",
    icon: ShieldCheckIcon,
    positive: true,
  },
  {
    label: "Admin sign-in",
    value: "Placeholder",
    note: "The sign-in screen is not wired yet. Shared API admin calls already require a verified admin role.",
    icon: LockIcon,
    positive: false,
  },
  {
    label: "Payment providers",
    value: "Backend-managed",
    note: "Provider credentials live only on the shared backend, which fails closed when none are configured.",
    icon: CreditCardIcon,
    positive: false,
  },
  {
    label: "Public registration",
    value: "User-only",
    note: "The shared policy always assigns the user role.",
    icon: BuildingIcon,
    positive: false,
  },
];

const accessModel = [
  {
    label: "Public sign-up",
    access: "User role only",
    note: "Administrator accounts cannot be created from public registration.",
    icon: UsersIcon,
  },
  {
    label: "User workspace",
    access: "Requires user role",
    note: "Protected by a server-side layout guard before rendering.",
    icon: UserRoundIcon,
  },
  {
    label: "Admin console",
    access: "Requires admin role",
    note: "Has its own sign-in, layout and server-side role check.",
    icon: KeyRoundIcon,
  },
];

function StatusPill({ positive, children }: { positive: boolean; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ring-1 ring-inset ${
        positive
          ? "bg-emerald-400/10 text-emerald-300 ring-emerald-400/20"
          : "bg-accent/10 text-accent ring-accent/20"
      }`}
    >
      <span
        className={`h-1 w-1 rounded-full ${positive ? "bg-emerald-300" : "bg-accent"}`}
      />
      {children}
    </span>
  );
}

export default function AdminDashboardPage() {
  return (
    <div className="mx-auto w-full max-w-6xl">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
            Admin overview
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-[-0.03em] text-white sm:text-3xl">
            Operations overview.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-white/60">
            Administrative visibility across the SHONAX platform. This console is
            intentionally separate from the user workspace.
          </p>
        </div>
        <Badge tone="dark">Admin role</Badge>
      </div>

      <Notice
        tone="dark"
        title="Admin sign-in is not wired yet"
        className="mt-6"
      >
        This console is visible through a development preview session. The
        shared API and its admin endpoints are ready, and every call requires a
        verified administrator role resolved server-side. The admin sign-in
        screen remains a placeholder until Supabase session wiring is added.
      </Notice>

      <section aria-labelledby="status-heading" className="mt-8">
        <h2 id="status-heading" className="sr-only">
          Platform status
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statusCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="rounded-2xl border border-white/10 bg-night-panel p-5"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 text-white/65">
                    <Icon className="h-4 w-4" />
                  </span>
                  <StatusPill positive={card.positive}>
                    {card.value}
                  </StatusPill>
                </div>
                <p className="mt-4 text-sm font-semibold text-white">
                  {card.label}
                </p>
                <p className="mt-1.5 text-xs leading-5 text-white/65">
                  {card.note}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-2xl border border-white/10 bg-night-panel p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Access model
              </h2>
              <p className="mt-1 text-xs text-white/65">
                How the shared backend separates public, user and admin access.
              </p>
            </div>
            <Badge tone="dark">Server-side</Badge>
          </div>

          <ul className="mt-5 space-y-3">
            {accessModel.map((item) => {
              const Icon = item.icon;
              return (
                <li
                  key={item.label}
                  className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/5 text-accent">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-white/85">
                        {item.label}
                      </p>
                      <Badge tone="dark">{item.access}</Badge>
                    </div>
                    <p className="mt-1 text-xs leading-5 text-white/65">
                      {item.note}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>

          <p className="mt-5 border-t border-white/10 pt-4 text-xs leading-5 text-white/55">
            Hiding navigation is treated as a design choice, never as an access
            control.
          </p>
        </section>

        <section className="rounded-2xl border border-white/10 bg-night-panel p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-white">
              Admin activity
            </h2>
            <Badge tone="dark">Empty</Badge>
          </div>

          <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/5 text-white/55 ring-1 ring-white/10">
              <ActivityIcon className="h-5 w-5" />
            </span>
            <p className="mt-4 text-sm font-semibold text-white">
              No admin activity yet
            </p>
            <p className="mt-2 text-xs leading-6 text-white/55">
              Audit logs are available from the shared admin API. This console
              does not display them yet and no sample events are shown here.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
