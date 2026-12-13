"use client";

import { useState } from "react";
import { Badge, Notice } from "@/components/ui/feedback";
import { BellIcon, CheckIcon, XIcon, InfoIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";

export function NotificationsPage() {
  const [preferences, setPreferences] = useState<{
    successfulPayments: boolean;
    failedPayments: boolean;
    pendingPayments: boolean;
    accountUpdates: boolean;
    securityAlerts: boolean;
    inAppNotifications: boolean;
    emailNotifications: boolean;
  }>({
    successfulPayments: true,
    failedPayments: true,
    pendingPayments: true,
    accountUpdates: true,
    securityAlerts: true,
    inAppNotifications: true,
    emailNotifications: true,
  });

  return (
    <div className="space-y-5">
      <h2 className="text-base font-semibold text-ink">Notifications</h2>

      <Card className="p-5 sm:p-6">
        <h3 className="text-base font-semibold text-ink mb-4">Notification Preferences</h3>

        <dl className="space-y-3 text-sm">
          <div className="flex items-center gap-4">
            <BellIcon className="h-5 w-5 rounded-bg-brand text-white flex items-center justify-center text-[11px] font-semibold" />
            <div>
              <span className="font-medium text-ink">Successful payment notifications</span>
            </div>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <Switch
              checked={preferences.successfulPayments}
              onCheckedChange={(v: boolean) => setPreferences((p) => ({ ...p, successfulPayments: v }))}
            />
          </div>
          <p className="text-[11px] text-ink/60">
            Email and in-app notifications for successful payments.
          </p>
        </dl>

        <dl className="space-y-3 text-sm">
          <div className="flex items-center gap-4">
            <BellIcon className="h-5 w-5 rounded-bg-brand text-white flex items-center justify-center text-[11px] font-semibold" />
            <div>
              <span className="font-medium text-ink">Failed payment notifications</span>
            </div>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <Switch
              checked={preferences.failedPayments}
              onCheckedChange={(v: boolean) => setPreferences((p) => ({ ...p, failedPayments: v }))}
            />
          </div>
          <p className="text-[11px] text-ink/60">
            Email and in-app notifications for failed payments.
          </p>
        </dl>

        <dl className="space-y-3 text-sm">
          <div className="flex items-center gap-4">
            <BellIcon className="h-5 w-5 rounded-bg-brand text-white flex items-center justify-center text-[11px] font-semibold" />
            <div>
              <span className="font-medium text-ink">Pending payment updates</span>
            </div>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <Switch
              checked={preferences.pendingPayments}
              onCheckedChange={(v: boolean) => setPreferences((p) => ({ ...p, pendingPayments: v }))}
            />
          </div>
          <p className="text-[11px] text-ink/60">
            Notifications when payments are pending.
          </p>
        </dl>

        <dl className="space-y-3 text-sm">
          <div className="flex items-center gap-4">
            <BellIcon className="h-5 w-5 rounded-bg-brand text-white flex items-center justify-center text-[11px] font-semibold" />
            <div>
              <span className="font-medium text-ink">Account updates</span>
            </div>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <Switch
              checked={preferences.accountUpdates}
              onCheckedChange={(v: boolean) => setPreferences((p) => ({ ...p, accountUpdates: v }))}
            />
          </div>
          <p className="text-[11px] text-ink/60">
            Notifications about account changes and updates.
          </p>
        </dl>

        <dl className="space-y-3 text-sm">
          <div className="flex items-center gap-4">
            <BellIcon className="h-5 w-5 rounded-bg-brand text-white flex items-center justify-center text-[11px] font-semibold" />
            <div>
              <span className="font-medium text-ink">Security alerts</span>
            </div>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <Switch
              checked={preferences.securityAlerts}
              onCheckedChange={(v: boolean) => setPreferences((p) => ({ ...p, securityAlerts: v }))}
            />
          </div>
          <p className="text-[11px] text-ink/60">
            Security-related alerts and warnings.
          </p>
        </dl>
      </Card>

      <Card className="p-5 sm:p-6">
        <h3 className="text-base font-semibold text-ink mb-4">Delivery Method</h3>

        <dl className="space-y-3 text-sm">
          <div className="flex items-center gap-4">
            <InfoIcon className="h-5 w-5 rounded-bg-brand text-white flex items-center justify-center text-[11px] font-semibold" />
            <div>
              <span className="font-medium text-ink">In-app notifications</span>
            </div>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <Switch
              checked={preferences.inAppNotifications}
              onCheckedChange={(v: boolean) => setPreferences((p) => ({ ...p, inAppNotifications: v }))}
            />
          </div>
          <p className="text-[11px] text-ink/60">
            Receive notifications within the SHONAX dashboard.
          </p>
          <p className="text-[11px] text-ink/60 mt-1">
            Note: In-app notification delivery infrastructure is not yet implemented.
          </p>
          <Notice tone="info">
            <p>Switching this off will not disable email notifications.</p>
          </Notice>
        </dl>

        <dl className="space-y-3 text-sm">
          <div className="flex items-center gap-4">
            <InfoIcon className="h-5 w-5 rounded-bg-brand text-white flex items-center justify-center text-[11px] font-semibold" />
            <div>
              <span className="font-medium text-ink">Email notifications</span>
            </div>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <Switch
              checked={preferences.emailNotifications}
              onCheckedChange={(v: boolean) => setPreferences((p) => ({ ...p, emailNotifications: v }))}
            />
          </div>
          <p className="text-[11px] text-ink/60">
            Receive email notifications for the preferences above.
          </p>
          <p className="text-[11px] text-ink/60 mt-1">
            Note: Email delivery infrastructure is not yet implemented. Switching this
            off will only suppress emails; preferences are stored but not delivered.
          </p>
        </dl>
      </Card>
    </div>
  );
}