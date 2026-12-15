"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ROUTES } from "@/lib/routes";
import { publicApiFetch } from "@/lib/api/public-client";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/messages";
import {
  ArrowRightIcon,
  BuildingIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MailIcon,
  PhoneIcon,
  ShieldCheckIcon,
  UserRoundIcon,
} from "@/components/ui/icons";

const TERMS_VERSION = "2026-12";

const inputClass =
  "h-12 w-full rounded-xl border border-ink/15 bg-white pl-12 text-[15px] text-ink shadow-sm outline-none transition-colors placeholder:text-ink/40 focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-ivory/70";

export function SignupForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    accountType: "individual" as "individual" | "business",
    businessName: "",
    password: "",
    confirmPassword: "",
    acceptedTerms: false,
  });
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const next: Record<string, string> = {};
    if (!form.name.trim()) next.name = "Full name is required.";
    if (!form.email.trim()) next.email = "Email address is required.";
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      next.email = "Enter a valid email address.";
    if (!form.phone.trim()) next.phone = "Phone number is required.";
    else if (form.phone.trim().length > 40)
      next.phone = "Phone number must be 40 characters or fewer.";
    if (form.businessName.trim().length > 120)
      next.businessName = "Business name must be 120 characters or fewer.";
    else if (form.accountType === "business" && !form.businessName.trim())
      next.businessName = "Business name is required for a business account.";
    if (!form.password) next.password = "Password is required.";
    else if (form.password.length < 8)
      next.password = "Password should be at least 8 characters.";
    if (!form.confirmPassword) next.confirmPassword = "Please confirm your password.";
    else if (form.password !== form.confirmPassword)
      next.confirmPassword = "Passwords do not match.";
    if (!form.acceptedTerms)
      next.acceptedTerms = "You must accept the Terms and Privacy Policy to continue.";

    setFieldErrors(next);
    if (Object.keys(next).length > 0) {
      setError("Please fix the highlighted fields.");
      return;
    }

    setPending(true);
    try {
      const email = form.email.trim();

      // App-level per-email attempt gate. Supabase Auth still enforces its
      // own project limits; if this preflight is unreachable, registration
      // continues rather than blocking a legitimate user.
      const preflight = await publicApiFetch<{ allowed: boolean }>(
        "/api/v1/public/registration/attempts",
        { body: { email } },
      );
      if (!preflight.ok && preflight.code === "registration_rate_limited") {
        setError(preflight.message);
        return;
      }

      const supabase = getSupabaseBrowserClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password: form.password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(ROUTES.dashboard)}`,
          data: {
            full_name: form.name.trim(),
            phone: form.phone.trim(),
            account_type: form.accountType,
            business_name:
              form.accountType === "business"
                ? form.businessName.trim()
                : null,
            terms_accepted: true,
            terms_accepted_at: new Date().toISOString(),
            terms_version: TERMS_VERSION,
          },
        },
      });

      if (signUpError) {
        setError(getAuthErrorMessage(signUpError));
        return;
      }

      if (data.session) {
        router.replace(ROUTES.dashboard);
        router.refresh();
        return;
      }

      router.push(`${ROUTES.verifyEmail}?email=${encodeURIComponent(email)}`);
    } catch {
      setError(
        "Registration is temporarily unavailable. Please try again later.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="h-full rounded-[1.25rem] border border-line/70 bg-white p-6 shadow-[0_24px_70px_-48px_rgba(16,61,50,0.45)] sm:p-10">
      <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-brand-text sm:text-4xl">
        Create Account
      </h1>
      <p className="mt-2.5 text-base text-ink/75">
        Join SHONAX in just a few steps.
      </p>
      <span aria-hidden="true" className="mt-4 block h-1 w-14 rounded-full bg-accent" />

      {error ? (
        <div
          role="alert"
          className="mt-5 rounded-2xl border border-accent/30 bg-accent/[0.08] px-4 py-3 text-sm leading-6 text-ink/80"
        >
          {error}
        </div>
      ) : null}

      <form className="mt-7 space-y-4" onSubmit={onSubmit} noValidate>
        <div>
          <div className="relative">
            <label htmlFor="signup-name" className="sr-only">
              Full Name
            </label>
            <UserRoundIcon
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-text"
            />
            <input
              id="signup-name"
              name="name"
              autoComplete="name"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="Full Name"
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? "signup-name-error" : undefined}
              disabled={pending}
              className={`${inputClass} pr-4`}
            />
          </div>
          {fieldErrors.name ? (
            <p id="signup-name-error" className="mt-1.5 text-xs text-accent-strong">
              {fieldErrors.name}
            </p>
          ) : null}
        </div>

        <div>
          <div className="relative">
            <label htmlFor="signup-email" className="sr-only">
              Email Address
            </label>
            <MailIcon
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-text"
            />
            <input
              id="signup-email"
              name="email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
              placeholder="Email Address"
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? "signup-email-error" : undefined}
              disabled={pending}
              className={`${inputClass} pr-4`}
            />
          </div>
          {fieldErrors.email ? (
            <p id="signup-email-error" className="mt-1.5 text-xs text-accent-strong">
              {fieldErrors.email}
            </p>
          ) : null}
        </div>

        <div>
          <div className="relative">
            <label htmlFor="signup-phone" className="sr-only">
              Phone Number
            </label>
            <PhoneIcon
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-text"
            />
            <input
              id="signup-phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
              placeholder="Phone Number"
              maxLength={40}
              aria-invalid={Boolean(fieldErrors.phone)}
              aria-describedby={fieldErrors.phone ? "signup-phone-error" : undefined}
              disabled={pending}
              className={`${inputClass} pr-4`}
            />
          </div>
          {fieldErrors.phone ? (
            <p id="signup-phone-error" className="mt-1.5 text-xs text-accent-strong">
              {fieldErrors.phone}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="signup-account-type" className="mb-1.5 block text-sm font-medium text-ink">
            Account type
          </label>
          <select
            id="signup-account-type"
            name="accountType"
            value={form.accountType}
            onChange={(e) => {
              const value = e.target.value as "individual" | "business";
              set("accountType", value);
              if (value === "individual") set("businessName", "");
            }}
            disabled={pending}
            className="h-12 w-full rounded-xl border border-ink/15 bg-white px-4 text-[15px] text-ink shadow-sm outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-ivory/70"
          >
            <option value="individual">Individual</option>
            <option value="business">Business</option>
          </select>
        </div>

        {form.accountType === "business" ? (
          <div>
            <div className="relative">
              <label htmlFor="signup-business-name" className="sr-only">
                Business Name
              </label>
              <BuildingIcon
                aria-hidden="true"
                className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-text"
              />
              <input
                id="signup-business-name"
                name="businessName"
                autoComplete="organization"
                value={form.businessName}
                onChange={(e) => set("businessName", e.target.value)}
                placeholder="Business Name"
                maxLength={120}
                aria-invalid={Boolean(fieldErrors.businessName)}
                aria-describedby={
                  fieldErrors.businessName ? "signup-business-name-error" : undefined
                }
                disabled={pending}
                required
                className={`${inputClass} pr-4`}
              />
            </div>
            {fieldErrors.businessName ? (
              <p
                id="signup-business-name-error"
                className="mt-1.5 text-xs text-accent-strong"
              >
                {fieldErrors.businessName}
              </p>
            ) : null}
          </div>
        ) : null}

        <div>
          <div className="relative">
            <label htmlFor="signup-password" className="sr-only">
              Password
            </label>
            <LockIcon
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-text"
            />
            <input
              id="signup-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => set("password", e.target.value)}
              placeholder="Password"
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "signup-password-error" : undefined}
              disabled={pending}
              className={`${inputClass} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              aria-controls="signup-password"
              disabled={pending}
              className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-ink/60 transition-colors hover:text-brand-text disabled:opacity-50"
            >
              {showPassword ? (
                <EyeIcon className="h-5 w-5" aria-hidden="true" />
              ) : (
                <EyeOffIcon className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
          {fieldErrors.password ? (
            <p id="signup-password-error" className="mt-1.5 text-xs text-accent-strong">
              {fieldErrors.password}
            </p>
          ) : null}
        </div>

        <div>
          <div className="relative">
            <label htmlFor="signup-confirm" className="sr-only">
              Confirm Password
            </label>
            <LockIcon
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-text"
            />
            <input
              id="signup-confirm"
              name="confirmPassword"
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={(e) => set("confirmPassword", e.target.value)}
              placeholder="Confirm Password"
              aria-invalid={Boolean(fieldErrors.confirmPassword)}
              aria-describedby={
                fieldErrors.confirmPassword ? "signup-confirm-error" : undefined
              }
              disabled={pending}
              className={`${inputClass} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((v) => !v)}
              aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
              aria-pressed={showConfirmPassword}
              aria-controls="signup-confirm"
              disabled={pending}
              className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-ink/60 transition-colors hover:text-brand-text disabled:opacity-50"
            >
              {showConfirmPassword ? (
                <EyeIcon className="h-5 w-5" aria-hidden="true" />
              ) : (
                <EyeOffIcon className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
          {fieldErrors.confirmPassword ? (
            <p id="signup-confirm-error" className="mt-1.5 text-xs text-accent-strong">
              {fieldErrors.confirmPassword}
            </p>
          ) : null}
        </div>

        <div className="pt-1">
          <label className="flex items-start justify-center gap-2 text-center text-xs leading-5 text-ink/65">
            <input
              type="checkbox"
              name="terms"
              checked={form.acceptedTerms}
              onChange={(e) => set("acceptedTerms", e.target.checked)}
              aria-invalid={Boolean(fieldErrors.acceptedTerms)}
              aria-describedby={
                fieldErrors.acceptedTerms ? "signup-terms-error" : undefined
              }
              disabled={pending}
              className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-line text-brand-text focus:ring-brand/20"
            />
            <span>
              I agree to the{" "}
              <Link
                href={ROUTES.terms}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-brand-text underline-offset-2 hover:underline"
              >
                Terms
              </Link>{" "}
              and{" "}
              <Link
                href={ROUTES.privacy}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-brand-text underline-offset-2 hover:underline"
              >
                Privacy Policy
              </Link>
              .
            </span>
          </label>
          {fieldErrors.acceptedTerms ? (
            <p id="signup-terms-error" className="mt-1.5 text-center text-xs text-accent-strong">
              {fieldErrors.acceptedTerms}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-6 text-base font-semibold text-on-brand shadow-sm transition-colors hover:bg-brand-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60 sm:h-[3.25rem]"
        >
          {pending ? (
            "Creating account…"
          ) : (
            <>
              Create Account
              <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <div className="mt-7 flex items-center gap-4">
        <span aria-hidden="true" className="h-px flex-1 bg-ink/10" />
        <p className="text-sm whitespace-nowrap text-ink/60">
          Already have an account?{" "}
          <Link
            href={ROUTES.login}
            className="font-semibold text-brand-text underline decoration-brand/40 underline-offset-4 transition-colors hover:text-brand-text-strong"
          >
            Sign In
          </Link>
        </p>
        <span aria-hidden="true" className="h-px flex-1 bg-ink/10" />
      </div>

      <div className="mt-7 flex items-center gap-3 rounded-xl bg-[#e7f4ec] fixed-light px-4 py-3.5">
        <ShieldCheckIcon className="h-6 w-6 shrink-0 text-brand-text" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-ink">
            Your information is safe with us.
          </p>
          <p className="mt-0.5 text-xs text-ink/65">
            We use advanced security to protect your data.
          </p>
        </div>
      </div>
    </div>
  );
}
