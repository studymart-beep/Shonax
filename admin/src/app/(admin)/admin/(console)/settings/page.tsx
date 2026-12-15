import type { Metadata } from "next";
import { getAdminSession, getAdminSettings, isAdminApiConfigured } from "@/lib/api/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatDateTime, formatPercentFromBps } from "@/lib/format";
import { Notice } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard, DetailList } from "@/components/ui/section-card";
import { StatusPill } from "@/components/ui/status-pill";
import { LogoutButton } from "@/components/shell/logout-button";
import { Badge } from "@/components/ui/feedback";

export const metadata: Metadata = {
  title: "Settings",
  description: "Admin console configuration and platform settings.",
};

export const instant = false;

export default async function SettingsPage() {
  const [settings, session] = await Promise.all([
    getAdminSettings(),
    getAdminSession(),
  ]);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <PageHeader
        eyebrow="Settings"
        title="Console settings."
        description="Platform configuration as stored by the backend, plus the security posture of this admin app."
        actions={<Badge tone="dark">Admin only</Badge>}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard
          title="Platform settings"
          description="Read-only here. Financial settings are changed through secure backend operations, never from this console."
        >
          {!settings.ok ? (
            <Notice tone="dark" title="Platform settings unavailable">
              {settings.message}
            </Notice>
          ) : (
            <DetailList
              items={[
                {
                  label: "Commission rate",
                  value: formatPercentFromBps(settings.data.commissionRateBps),
                },
                {
                  label: "Default currency",
                  value: settings.data.defaultCurrency,
                },
                {
                  label: "Payouts enabled",
                  value: (
                    <StatusPill
                      status={settings.data.payoutsEnabled ? "active" : "disabled"}
                      label={settings.data.payoutsEnabled ? "Enabled" : "Disabled"}
                    />
                  ),
                },
                {
                  label: "Last updated",
                  value: formatDateTime(settings.data.updatedAt),
                },
              ]}
            />
          )}
          <p className="mt-4 border-t border-white/10 pt-3 text-xs leading-5 text-white/45">
            The merchant split remains 1% SHONAX / 99% merchant. This console
            never changes the commission rate.
          </p>
        </SectionCard>

        <SectionCard
          title="Administrator"
          description="Identity resolved from your Supabase session and the trusted backend role."
        >
          {!session.ok ? (
            <Notice tone="dark" title="Session unavailable">
              {session.message}
            </Notice>
          ) : (
            <DetailList
              items={[
                { label: "Email", value: session.data.email },
                {
                  label: "Trusted role",
                  value: <StatusPill status={session.data.role} />,
                },
                {
                  label: "User ID",
                  value: (
                    <span className="font-mono text-xs">
                      {session.data.userId}
                    </span>
                  ),
                },
              ]}
            />
          )}
          <div className="mt-5 border-t border-white/10 pt-4">
            <LogoutButton className="inline-flex h-10 items-center justify-center rounded-full border border-white/15 px-5 text-xs font-medium text-white/75 transition-colors hover:bg-white/5 hover:text-white disabled:opacity-50" />
          </div>
        </SectionCard>

        <SectionCard
          title="Deployment"
          description="What this admin app has configured at runtime."
        >
          <DetailList
            items={[
              {
                label: "SHONAX API",
                value: (
                  <StatusPill
                    status={isAdminApiConfigured() ? "active" : "disabled"}
                    label={isAdminApiConfigured() ? "Configured" : "Missing"}
                  />
                ),
              },
              {
                label: "Supabase Auth",
                value: (
                  <StatusPill
                    status={isSupabaseConfigured() ? "active" : "disabled"}
                    label={isSupabaseConfigured() ? "Configured" : "Missing"}
                  />
                ),
              },
              {
                label: "Service-role key",
                value: (
                  <StatusPill
                    status="disabled"
                    label="Never in this app"
                  />
                ),
              },
            ]}
          />
          <p className="mt-4 border-t border-white/10 pt-3 text-xs leading-5 text-white/45">
            Only public Supabase values belong in the admin frontend. The
            service-role key, payment provider secrets and webhook secrets stay
            on the backend.
          </p>
        </SectionCard>

        <SectionCard
          title="Access model"
          description="How administrator access is decided."
        >
          <ul className="space-y-3 text-xs leading-5 text-white/60">
            <li className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <p className="font-semibold text-white/80">Role source</p>
              <p className="mt-1">
                <span className="font-mono text-[11px] text-white/70">
                  public.user_roles
                </span>{" "}
                is server-controlled. Profile metadata and public sign-up can
                never grant the admin role.
              </p>
            </li>
            <li className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <p className="font-semibold text-white/80">Every request</p>
              <p className="mt-1">
                The backend resolves the caller&apos;s role from the verified
                access token and enforces it with{" "}
                <span className="font-mono text-[11px] text-white/70">
                  requireAdmin
                </span>{" "}
                for every admin endpoint.
              </p>
            </li>
            <li className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <p className="font-semibold text-white/80">Frontend</p>
              <p className="mt-1">
                Navigation and page guards are UX only. They are never treated
                as access control.
              </p>
            </li>
          </ul>
        </SectionCard>
      </div>
    </div>
  );
}
