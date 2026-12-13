import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { Badge, Notice } from "@/components/ui/feedback";
import { getProfileCompletion } from "@/lib/dashboard/profile";
import type { ShonaxProfile } from "@/lib/supabase/profile";
import { RetryButton } from "./retry-button";

export function ProfileSummary({
  profile,
  displayName,
  email,
  emailVerified,
}: {
  profile: ShonaxProfile | null;
  displayName: string;
  email: string;
  emailVerified: boolean;
}) {
  const completion = getProfileCompletion(profile, emailVerified);
  const accountType = profile?.account_type ?? null;

  return (
    <section className="rounded-2xl border border-line bg-white p-4 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Your profile</h2>
          <p className="mt-1 text-xs leading-5 text-ink/60">
            Details from your secure account record.
          </p>
        </div>
        <Link
          href={ROUTES.dashboardSettings}
          className="shrink-0 text-xs font-semibold text-brand-text transition-colors hover:text-brand-text-strong"
        >
          Edit profile
        </Link>
      </div>

      <div className="mt-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">
            {profile?.full_name ?? displayName}
          </p>
          <p className="mt-0.5 truncate text-xs text-ink/55">{email}</p>
        </div>
        <Badge tone={emailVerified ? "neutral" : "accent"}>
          {emailVerified ? "Email verified" : "Verification pending"}
        </Badge>
      </div>

      <dl className="mt-4 space-y-3 text-sm">
        <div className="flex items-start justify-between gap-4">
          <dt className="text-ink/55">Phone</dt>
          <dd className="max-w-[62%] break-words text-right font-medium text-ink">
            {profile?.phone?.trim() || "—"}
          </dd>
        </div>
        <div className="flex items-start justify-between gap-4">
          <dt className="text-ink/55">Account type</dt>
          <dd className="text-right font-medium capitalize text-ink">
            {accountType ?? "—"}
          </dd>
        </div>
        {accountType === "business" || profile?.business_name?.trim() ? (
          <div className="flex items-start justify-between gap-4">
            <dt className="text-ink/55">Business name</dt>
            <dd className="max-w-[62%] break-words text-right font-medium text-ink">
              {profile?.business_name?.trim() || "—"}
            </dd>
          </div>
        ) : null}
      </dl>

      {profile ? (
        <div className="mt-5 rounded-2xl border border-line bg-ivory/50 p-3.5">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-medium text-ink/65">Profile completion</span>
            <span className="font-semibold text-brand-text">
              {completion.percent}%
            </span>
          </div>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-line"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={completion.percent}
            aria-label="Profile completion"
          >
            <div
              className="h-full rounded-full bg-brand transition-[width]"
              style={{ width: `${completion.percent}%` }}
            />
          </div>
          <p className="mt-2 text-[11px] leading-5 text-ink/55">
            {completion.missing.length === 0
              ? "All required profile details are complete."
              : `Add ${completion.missing.join(", ")} to complete your profile.`}
          </p>
        </div>
      ) : null}

      {!profile ? (
        <Notice
          tone="warning"
          title="Profile record unavailable"
          className="mt-4"
        >
          <p>
            Your auth account is active, but the profile row could not be
            loaded. This can be a temporary connection problem. Retry, and if it
            continues, confirm the Supabase profiles migration has been applied.
          </p>
          <RetryButton label="Retry profile" className="mt-3" />
        </Notice>
      ) : null}
    </section>
  );
}
