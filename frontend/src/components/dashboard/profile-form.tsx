"use client";

import { useActionState } from "react";
import { updateProfileAction } from "@/app/actions/profile";
import { buttonClasses } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/form-field";
import { initialProfileUpdateState } from "@/lib/dashboard/profile";
import type { ShonaxProfile } from "@/lib/supabase/profile";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;

  return (
    <p id={id} className="mt-1.5 text-xs text-accent-strong">
      {message}
    </p>
  );
}

export function ProfileForm({
  profile,
  email,
}: {
  profile: ShonaxProfile;
  email: string;
}) {
  const [state, formAction, pending] = useActionState(
    updateProfileAction,
    initialProfileUpdateState,
  );

  const isBusiness = profile.account_type === "business";

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {state.status !== "idle" ? (
        <div aria-live="polite">
          <Notice
            tone={state.status === "success" ? "info" : "warning"}
            title={
              state.status === "success"
                ? "Profile updated"
                : "Could not update profile"
            }
          >
            {state.message}
          </Notice>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <TextField
            id="settings-full-name"
            name="full_name"
            label="Full name"
            autoComplete="name"
            defaultValue={profile.full_name}
            maxLength={120}
            required
            disabled={pending}
            aria-invalid={Boolean(state.fieldErrors.full_name)}
            aria-describedby={
              state.fieldErrors.full_name
                ? "settings-full-name-error"
                : undefined
            }
          />
          <FieldError
            id="settings-full-name-error"
            message={state.fieldErrors.full_name}
          />
        </div>

        <div>
          <TextField
            id="settings-phone"
            name="phone"
            label="Phone number"
            type="tel"
            autoComplete="tel"
            defaultValue={profile.phone}
            maxLength={40}
            required
            disabled={pending}
            aria-invalid={Boolean(state.fieldErrors.phone)}
            aria-describedby={
              state.fieldErrors.phone ? "settings-phone-error" : undefined
            }
          />
          <FieldError
            id="settings-phone-error"
            message={state.fieldErrors.phone}
          />
        </div>
      </div>

      <div>
        <TextField
          id="settings-business-name"
          name="business_name"
          label={isBusiness ? "Business name" : "Business name (optional)"}
          autoComplete="organization"
          defaultValue={profile.business_name ?? ""}
          maxLength={120}
          required={isBusiness}
          disabled={pending}
          aria-invalid={Boolean(state.fieldErrors.business_name)}
          aria-describedby={
            state.fieldErrors.business_name
              ? "settings-business-name-error"
              : "settings-business-name-help"
          }
        />
        <FieldError
          id="settings-business-name-error"
          message={state.fieldErrors.business_name}
        />
        {!state.fieldErrors.business_name ? (
          <p
            id="settings-business-name-help"
            className="mt-1.5 text-[11px] leading-5 text-ink/60"
          >
            {isBusiness
              ? "The business name shown for this business account."
              : "Operating a business? Add your business name here now or complete it later at any time — you can keep using SHONAX as an Individual in the meantime."}
          </p>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <TextField
            id="settings-email"
            label="Email address"
            type="email"
            value={email}
            readOnly
            disabled
          />
          <p className="mt-1.5 text-[11px] leading-5 text-ink/60">
            Email is read-only in this workspace.
          </p>
        </div>

        <div>
          <TextField
            id="settings-account-type"
            label="Account type"
            value={isBusiness ? "Business" : "Individual"}
            readOnly
            disabled
          />
          <p className="mt-1.5 text-[11px] leading-5 text-ink/60">
            {isBusiness
              ? "Account type is set during registration and cannot be changed here."
              : "New accounts start as Individual. Adding a business name above does not change your account type."}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <button
          type="submit"
          disabled={pending}
          className={buttonClasses("primary", "md")}
        >
          {pending ? "Saving…" : "Save changes"}
        </button>
        <p className="text-[11px] leading-5 text-ink/60">
          Only your name, phone and business name can be updated.
        </p>
      </div>
    </form>
  );
}
