import type { Metadata } from "next";
import type { AdminOverview } from "@shonax/backend/contracts";
import { getAdminOverview } from "@/lib/api/client";
import { Badge, Notice } from "@/components/ui/feedback";
import {
  ActivityIcon,
  BuildingIcon,
  CreditCardIcon,
  KeyRoundIcon,
  LayersIcon,
  ShieldCheckIcon,
  UserRoundIcon,
  UsersIcon,
} from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Operations overview",
  description: "SHONAX admin operations overview.",
};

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
    note: "Signed-in users reach this shell, but the backend APIs enforce the admin role server-side for every data request.",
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

function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

function formatMinorAmount(minor: number, currency: string): string {
  const code = currency.trim().toUpperCase();
  try {
    const formatter = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
    });
    const exponent =
      formatter.resolvedOptions().maximumFractionDigits ?? 2;
    return formatter.format(minor / 10 ** exponent);
  } catch {
    return `${formatCount(minor)} ${code} (minor units)`;
  }
}

function isAccessDenied(
  result: Extract<Awaited<ReturnType<typeof getAdminOverview>>, { ok: false }>,
): boolean {
  if (result.status === 401 || result.status === 403) return true;
  const code = (result.code ?? "").toLowerCase();
  return (
    code.includes("forbidden") ||
    code.includes("unauthorized") ||
    code.includes("not_admin") ||
    code.includes("admin_required")
  );
}

function OverviewCards({ overview }: { overview: AdminOverview }) {
  const cards = [
    {
      label: "Users",
      value: formatCount(overview.users),
      note: "Total registered user accounts returned by the API.",
      icon: UsersIcon,
      positive: overview.users > 0,
    },
    {
      label: "Active payment links",
      value: formatCount(overview.activePaymentLinks),
      note: "Payment links currently active on the platform.",
      icon: CreditCardIcon,
      positive: overview.activePaymentLinks > 0,
    },
    {
      label: "Successful payments",
      value: formatCount(overview.successfulPayments),
      note: "Payments recorded as successful by the backend.",
      icon: ShieldCheckIcon,
      positive: overview.successfulPayments > 0,
    },
    {
      label: "Gross volume",
      value: formatMinorAmount(overview.grossVolumeMinor, overview.currency),
      note: `Gross processed volume in ${overview.currency.toUpperCase()}.`,
      icon: BuildingIcon,
      positive: overview.grossVolumeMinor > 0,
    },
    {
      label: "Pending payouts",
      value: formatCount(overview.pendingPayouts),
      note: "Payouts still pending settlement.",
      icon: KeyRoundIcon,
      positive: overview.pendingPayouts === 0,
    },
    {
      label: "Open disputes",
      value: formatCount(overview.openDisputes),
      note: "Disputes currently open for review.",
      icon: ActivityIcon,
      positive: overview.openDisputes === 0,
    },
    {
      label: "Payment provider",
      value: overview.provider.name,
      note: overview.provider.configured
        ? "Provider credentials are configured on the backend."
        : "No provider credentials are configured on the backend.",
      icon: CreditCardIcon,
      positive: overview.provider.configured,
    },
    {
      label: "Database",
      value: overview.databaseConnected ? "Connected" : "Not connected",
      note: overview.databaseConnected
        ? "The backend reports a live database connection."
        : "The backend reports the database is not connected.",
      icon: LayersIcon,
      positive: overview.databaseConnected,
    },
  ];

  return (
    <section aria-labelledby="status-heading" className="mt-8">
      <h2 id="status-heading" className="sr-only">
        Platform status
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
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
  );
}

export default async function AdminDashboardPage() {
  const result = await getAdminOverview();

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

      {result.ok ? (
        <OverviewCards overview={result.data} />
      ) : isAccessDenied(result) ? (
        <Notice
          tone="dark"
          title="Admin access required"
          className="mt-6"
        >
          Your signed-in account does not have administrator access. The
          backend enforces the admin role server-side for every admin API
          request, so this console cannot load platform data for your
          account. {result.message}
        </Notice>
      ) : (
        <Notice tone="dark" title="Overview unavailable" className="mt-6">
          Platform totals could not be loaded from the admin API.
          {result.code ? ` (${result.code})` : ""} {result.message}
        </Notice>
      )}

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
            <Badge tone="dark">API only</Badge>
          </div>

          <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/5 text-white/55 ring-1 ring-white/10">
              <ActivityIcon className="h-5 w-5" />
            </span>
            <p className="mt-4 text-sm font-semibold text-white">
              No admin activity shown in this console yet
            </p>
            <p className="mt-2 text-xs leading-6 text-white/55">
              Audit logs are available from the shared admin API
              (GET /api/v1/admin/audit-logs) but are not wired into this
              console yet, so no sample or recent events are shown here.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
