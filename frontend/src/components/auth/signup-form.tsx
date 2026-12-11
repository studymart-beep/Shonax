"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ROUTES } from "@/lib/routes";
import { buttonClasses } from "@/components/ui/button";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/messages";

type AccountType = "individual" | "business";

const TERMS_VERSION = "2026-12";

export function SignupForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    accountType: "individual" as AccountType,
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
    if (!form.password) next.password = "Password is required.";
    else if (form.password.length < 8)
      next.password = "Password should be at least 8 characters.";
    if (!form.confirmPassword) next.confirmPassword = "Please confirm your password.";
    else if (form.password !== form.confirmPassword)
      next.confirmPassword = "Passwords do not match.";
    if (form.accountType === "business" && !form.businessName.trim())
      next.businessName = "Business name is required for business accounts.";
    if (!form.acceptedTerms)
      next.acceptedTerms = "You must accept the Terms and Privacy Policy to continue.";

    setFieldErrors(next);
    if (Object.keys(next).length > 0) {
      setError("Please fix the highlighted fields.");
      return;
    }

    setPending(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const email = form.email.trim();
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
              form.accountType === "business" ? form.businessName.trim() : null,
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
        "Authentication is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to this deployment.",
      );
    } finally {
      setPending(false);
    }
  }

  const inputClass =
    "mt-2 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-sm text-ink shadow-sm outline-none transition-colors placeholder:text-ink/45 focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-ivory/70";
  const labelClass = "text-sm font-medium text-ink/70";

  return (
    <div className="rounded-3xl border border-line bg-white p-6 shadow-[0_24px_70px_-48px_rgba(16,61,50,0.45)] sm:p-8">
      <h2 className="text-xl font-semibold tracking-[-0.02em] text-brand">
        Create your account
      </h2>
      <p className="mt-2 text-sm leading-6 text-ink/65">
        Start collecting payments with a SHONAX user account.
      </p>

      {error ? (
        <div
          role="alert"
          className="mt-5 rounded-2xl border border-accent/30 bg-accent/[0.08] px-4 py-3 text-sm leading-6 text-ink/80"
        >
          {error}
        </div>
      ) : null}

      <form className="mt-6 space-y-5" onSubmit={onSubmit} noValidate>
        <div>
          <label htmlFor="signup-name" className={labelClass}>Full name</label>
          <input id="signup-name" name="name" autoComplete="name" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Your full name" disabled={pending} className={inputClass} />
          {fieldErrors.name ? <p className="mt-1.5 text-xs text-accent-strong">{fieldErrors.name}</p> : null}
        </div>

        <div>
          <label htmlFor="signup-email" className={labelClass}>Email address</label>
          <input id="signup-email" name="email" type="email" autoComplete="email" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="you@company.com" disabled={pending} className={inputClass} />
          {fieldErrors.email ? <p className="mt-1.5 text-xs text-accent-strong">{fieldErrors.email}</p> : null}
        </div>

        <div>
          <label htmlFor="signup-phone" className={labelClass}>Phone number</label>
          <input id="signup-phone" name="phone" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+234..." disabled={pending} className={inputClass} />
          {fieldErrors.phone ? <p className="mt-1.5 text-xs text-accent-strong">{fieldErrors.phone}</p> : null}
        </div>

        <div>
          <span className={labelClass}>Account type</span>
          <div className="mt-2 grid grid-cols-2 gap-3">
            {(["individual", "business"] as const).map((type) => (
              <label key={type} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-3 text-sm ${form.accountType === type ? "border-brand bg-brand-soft/40 text-brand" : "border-line bg-white text-ink/70"}`}>
                <input
                  type="radio"
                  name="accountType"
                  value={type}
                  checked={form.accountType === type}
                  onChange={() => set("accountType", type)}
                  disabled={pending}
                  className="h-4 w-4 border-line text-brand focus:ring-brand/20"
                />
                <span className="font-medium capitalize">{type}</span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs leading-5 text-ink/60">
            Public sign-up creates a user account only. Privileged accounts are provisioned separately.
          </p>
        </div>

        {form.accountType === "business" ? (
          <div className="rounded-2xl border border-line bg-ivory/60 p-4">
            <p className="text-sm font-medium text-ink">Business information</p>
            <p className="mt-1 text-xs leading-5 text-ink/60">
              Additional business details can be completed during onboarding.
            </p>
            <div className="mt-4">
              <label htmlFor="signup-business" className={labelClass}>Business name</label>
              <input id="signup-business" name="businessName" autoComplete="organization" value={form.businessName} onChange={(e) => set("businessName", e.target.value)} placeholder="Your business name" disabled={pending} className={inputClass} />
              {fieldErrors.businessName ? <p className="mt-1.5 text-xs text-accent-strong">{fieldErrors.businessName}</p> : null}
            </div>
          </div>
        ) : null}

        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="signup-password" className={labelClass}>Password</label>
            <button type="button" onClick={() => setShowPassword((v) => !v)} disabled={pending} className="text-xs font-medium text-brand hover:text-brand-strong" aria-pressed={showPassword}>
              {showPassword ? "Hide passwords" : "Show passwords"}
            </button>
          </div>
          <input id="signup-password" name="password" type={showPassword ? "text" : "password"} autoComplete="new-password" value={form.password} onChange={(e) => set("password", e.target.value)} placeholder="At least 8 characters" disabled={pending} className={inputClass} />
          {fieldErrors.password ? <p className="mt-1.5 text-xs text-accent-strong">{fieldErrors.password}</p> : null}
        </div>

        <div>
          <label htmlFor="signup-confirm" className={labelClass}>Confirm password</label>
          <input id="signup-confirm" name="confirmPassword" type={showPassword ? "text" : "password"} autoComplete="new-password" value={form.confirmPassword} onChange={(e) => set("confirmPassword", e.target.value)} placeholder="Confirm your password" disabled={pending} className={inputClass} />
          {fieldErrors.confirmPassword ? <p className="mt-1.5 text-xs text-accent-strong">{fieldErrors.confirmPassword}</p> : null}
        </div>

        <div>
          <label className="flex items-start gap-3 text-sm text-ink/70">
            <input
              type="checkbox"
              name="terms"
              checked={form.acceptedTerms}
              onChange={(e) => set("acceptedTerms", e.target.checked)}
              disabled={pending}
              className="mt-0.5 h-4 w-4 rounded border-line text-brand focus:ring-brand/20"
            />
            <span>
              I agree to the <span className="font-medium text-brand">Terms</span> and <span className="font-medium text-brand">Privacy Policy</span>.
            </span>
          </label>
          {fieldErrors.acceptedTerms ? <p className="mt-1.5 text-xs text-accent-strong">{fieldErrors.acceptedTerms}</p> : null}
        </div>

        <button type="submit" disabled={pending} className={buttonClasses("primary", "md", "w-full")}>
          {pending ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-ink/65">
        Already have an account?{" "}
        <Link href={ROUTES.login} className="font-semibold text-brand hover:text-brand-strong">
          Sign in
        </Link>
      </p>
    </div>
  );
}
