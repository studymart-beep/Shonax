"use client";

import { useActionState } from "react";
import Link from "next/link";
import type { AccountSettings } from "@shonax/backend/contracts";
import { updateNotificationsAction } from "@/app/actions/settings";
import { buttonClasses } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { BellIcon, MailIcon } from "@/components/ui/icons";
import { ROUTES } from "@/lib/routes";
import {
  initialSettingsActionState,
  notificationPreferenceOptions,
  type NotificationPreferenceKey,
} from "@/lib/dashboard/settings";

function ToggleField({
  name,
  label,
  description,
  defaultChecked,
  disabled = false,
  badge,
}: {
  name: string;
  label: string;
  description: string;
  defaultChecked: boolean;
  disabled?: boolean;
  badge?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-line bg-white p-4 transition-colors hover:border-brand/20">
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-ink">{label}</span>
          {badge ? (
            <span className="rounded-full bg-ivory px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-ink/55">
              {badge}
            </span>
          ) : null}
        </span>
        <span className="mt-1 block text-xs leading-5 text-ink/60">
          {description}
        </span>
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input
          type="checkbox"
          name={name}
          defaultChecked={defaultChecked}
          disabled={disabled}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="relative h-6 w-11 rounded-full bg-line transition-colors peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand peer-focus-visible:ring-offset-2 peer-disabled:opacity-45 peer-checked:after:translate-x-5 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform"
        />
      </span>
    </label>
  );
}

export function NotificationsPage({
  settings,
  loadError,
}: {
  settings: AccountSettings | null;
  loadError: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    updateNotificationsAction,
    initialSettingsActionState,
  );

  const preferences = settings?.notificationPreferences;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-ink">Notifications</h2>
        <p className="mt-1 text-xs leading-5 text-ink/60">
          Choose which account events you want to be notified about and which
          channels are preferred.
        </p>
        <Link
          href={ROUTES.dashboardNotifications}
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-text underline decoration-brand/40 underline-offset-4 hover:text-brand-text-strong"
        >
          Open notification centre
        </Link>
      </div>

      <Notice tone="info" title="How notifications work">
        <p>
          Notifications appear here when something important happens on your
          account, such as a confirmed payment. Email notifications are sent
          when email is available for your account; if email isn’t available,
          notifications still appear in your notification centre.
        </p>
      </Notice>

      {loadError ? (
        <Notice tone="warning" title="Notification preferences unavailable">
          <p>{loadError}</p>
          <p>
            Defaults are shown below. You can change them and save — saving
            retries loading and saving your preferences.
          </p>
        </Notice>
      ) : null}

        <form action={formAction} className="space-y-5">
          {state.status !== "idle" ? (
            <div aria-live="polite">
              <Notice
                tone={state.status === "success" ? "info" : "warning"}
                title={
                  state.status === "success"
                    ? "Notification preferences saved"
                    : "Could not save notification preferences"
                }
              >
                <p>{state.message}</p>
              </Notice>
            </div>
          ) : null}

          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <BellIcon className="h-4 w-4 text-brand-text" />
              <h3 className="text-sm font-semibold text-ink">
                Notification events
              </h3>
            </div>

            <ToggleField
              name="notificationsEnabled"
              label="Account notifications"
              description="Master preference for account event notifications. Individual event choices are still stored when this is off."
              defaultChecked={settings?.notificationsEnabled ?? true}
              disabled={pending}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              {notificationPreferenceOptions.map((option) => (
                <ToggleField
                  key={option.key}
                  name={option.key}
                  label={option.label}
                  description={option.description}
                  defaultChecked={
                    preferences?.[option.key as NotificationPreferenceKey] ??
                    true
                  }
                  disabled={pending}
                />
              ))}
            </div>
          </div>

          <div className="space-y-3 border-t border-line pt-5">
            <div className="flex items-center gap-2">
              <MailIcon className="h-4 w-4 text-brand-text" />
              <h3 className="text-sm font-semibold text-ink">
                Preferred delivery channels
              </h3>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <ToggleField
                name="email"
                label="Email"
                description="Receive an email for the selected events."
                defaultChecked={preferences?.email ?? true}
                disabled={pending}
                badge="Email"
              />
              <ToggleField
                name="inApp"
                label="In-app"
                description="Show the selected events in your dashboard notification centre."
                defaultChecked={preferences?.inApp ?? true}
                disabled={pending}
                badge="In-app"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <button
              type="submit"
              disabled={pending}
              className={buttonClasses("primary", "md")}
            >
              {pending ? "Saving…" : "Save notification preferences"}
            </button>
            <p className="text-[11px] leading-5 text-ink/55">
              Security alert emails respect this preference too. Keep them on so
              you hear about sign-in and two-factor changes.
            </p>
          </div>
        </form>
    </div>
  );
}
