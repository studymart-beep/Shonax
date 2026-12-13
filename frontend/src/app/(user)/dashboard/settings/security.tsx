"use client";

import { useState } from "react";
import { Badge, Notice } from "@/components/ui/feedback";
import { ShieldCheckIcon, InfoIcon, KeyIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function SecurityPage() {
  const [changePassword, setChangePassword] = useState<{
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }>({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const [state, setState] = useState<{ status: "idle" | "success" | "error"; message: string }>({
    status: "idle",
    message: "",
  });

  return (
    <div className="space-y-5">
      <h2 className="text-base font-semibold text-ink">Security</h2>

      <Card className="p-5 sm:p-6">
        <h3 className="text-base font-semibold text-ink mb-4">Change Password</h3>

        <div className="space-y-4">
          <div>
            <Label htmlId="current-password" className="block text-sm font-medium text-ink">
              Current password
            </Label>
            <Input
              type="password"
              htmlId="current-password"
              placeholder="Enter your current password"
              className="w-full"
            />
          </div>

          <div>
            <Label htmlId="new-password" className="block text-sm font-medium text-ink">
              New password
            </Label>
            <Input
              type="password"
              htmlId="new-password"
              placeholder="Enter new password"
              className="w-full"
            />
          </div>

          <div>
            <Label htmlId="confirm-password" className="block text-sm font-medium text-ink">
              Confirm new password
            </Label>
            <Input
              type="password"
              htmlId="confirm-password"
              placeholder="Confirm new password"
              className="w-full"
            />
          </div>

          <Button type="button" className="w-full">
            {state.status === "submitting" ? "Updating…" : "Change Password"}
          </Button>
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <h3 className="text-base font-semibold text-ink mb-4">Two-Factor Authentication</h3>

        <Notice tone="info">
          <p>
            Two-factor authentication is not yet supported in this SHONAX deployment.
            You can still change your password using the form above. Supabase
            authentication handles password security.
          </p>
        </Notice>
      </Card>

      <Card className="p-5 sm:p-6">
        <h3 className="text-base font-semibold text-ink mb-4">Login Activity</h3>

        <Notice tone="info">
          <p>
            Login activity tracking is not yet implemented. This feature would show
            recent sign-ins, locations, and device information. For now, you can
            sign out of all devices using Supabase authentication.
          </p>
        </Notice>
      </Card>

      <Card className="p-5 sm:p-6">
        <h3 className="text-base font-semibold text-ink mb-4">Sign out of other devices</h3>

        <Button
          type="button"
          onClick={() => {
            window.location.href = "/logout";
          }}
          className="w-full"
        >
          Sign out of all other devices
        </Button>
      </Card>
    </div>
  );
}