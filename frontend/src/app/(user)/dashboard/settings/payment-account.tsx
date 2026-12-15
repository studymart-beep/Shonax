"use client";

import { useActionState } from "react";
import type {
  PayoutAccountResponse,
  SettlementBank,
} from "@shonax/backend/contracts";
import { savePayoutAccountAction } from "@/app/actions/settings";
import { buttonClasses } from "@/components/ui/button";
import { Badge, Notice } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/form-field";
import { CheckIcon, WalletIcon } from "@/components/ui/icons";
import {
  formatDashboardDate,
  type DisplayFormatOptions,
} from "@/lib/dashboard/format";
import {
  initialSettingsActionState,
  maskAccountNumber,
} from "@/lib/dashboard/settings";

function FieldError({ message }: { message?: string }) {
  if (!message) return null;

  return <p className="mt-1.5 text-xs text-accent-strong">{message}</p>;
}

export function PaymentAccountPage({
  payout,
  loadError,
  banks,
  banksError,
  format,
}: {
  payout: PayoutAccountResponse | null;
  loadError: string | null;
  banks: SettlementBank[];
  banksError: string | null;
  format?: DisplayFormatOptions;
}) {
  const [state, formAction, pending] = useActionState(
    savePayoutAccountAction,
    initialSettingsActionState,
  );

  const account = payout?.hasAccount ? payout.payout : null;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-ink">Payment Account</h2>
        <p className="mt-1 text-xs leading-5 text-ink/60">
          Connect your bank account to receive settlements from payment links.
          Your bank verifies the account before settlements are set up.
        </p>
      </div>

      {loadError ? (
        <Notice tone="warning" title="Settlement account unavailable">
          <p>{loadError}</p>
        </Notice>
      ) : null}

      {!loadError && payout && !account ? (
        <Notice tone="warning" title="No settlement account">
          <p>
            No settlement account is connected yet. Add your bank account
            below and SHONAX will verify it and set up your settlements.
          </p>
        </Notice>
      ) : null}

      {account && !account.settlementReady ? (
        <Notice tone="warning" title="Checkout is unavailable for your links">
          <p>
            Customers cannot pay through your payment links until settlement
            setup is finished. Re-enter your bank details below to complete
            it. Nothing is charged to your customers in the meantime.
          </p>
        </Notice>
      ) : null}

      {account ? (
        <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-text">
                <WalletIcon className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Settlement account
                </h3>
                <p className="mt-0.5 text-xs text-ink/55">
                  Bank account verified
                </p>
              </div>
            </div>
            <Badge tone={account.settlementReady ? "neutral" : "accent"}>
              {account.settlementReady ? "Connected" : "Verification pending"}
            </Badge>
          </div>

          <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-xl bg-ivory/70 p-3">
              <dt className="text-xs font-medium text-ink/55">Bank</dt>
              <dd className="mt-1 font-medium text-ink">
                {account.bankName || "—"}
              </dd>
            </div>
            <div className="rounded-xl bg-ivory/70 p-3">
              <dt className="text-xs font-medium text-ink/55">
                Account number
              </dt>
              <dd className="mt-1 font-mono text-ink">
                {maskAccountNumber(account.accountNumber)}
              </dd>
            </div>
            <div className="rounded-xl bg-ivory/70 p-3">
              <dt className="text-xs font-medium text-ink/55">
                Verified account name
              </dt>
              <dd className="mt-1 font-medium text-ink">
                {account.verifiedAccountName || "—"}
              </dd>
            </div>
            <div className="rounded-xl bg-ivory/70 p-3">
              <dt className="text-xs font-medium text-ink/55">
                Settlement account
              </dt>
              <dd className="mt-1 flex items-center gap-2 font-medium text-ink">
                {account.settlementReady ? (
                  <>
                    <CheckIcon className="h-4 w-4 text-brand-text" />
                    <span>Ready to receive settlements</span>
                  </>
                ) : (
                  <span className="text-accent-strong">Not ready yet</span>
                )}
              </dd>
            </div>
          </dl>

          <p className="mt-4 text-[11px] leading-5 text-ink/55">
            Only a masked account number is stored and displayed. The full
            number is used once during verification and is never shown again.
            {account.updatedAt
              ? ` Last updated ${formatDashboardDate(account.updatedAt, format)}.`
              : ""}
          </p>
        </div>
      ) : null}

      <div className="rounded-2xl border border-line bg-ivory/40 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-brand-text">
            <WalletIcon className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-ink">
              {account?.settlementReady
                ? "Update bank account"
                : account
                  ? "Finish settlement setup"
                  : "Add bank account"}
            </h3>
            <p className="mt-0.5 text-xs leading-5 text-ink/55">
              {account?.settlementReady
                ? "Changing this account changes where your settlements are paid. The new details are verified with your bank first, and the update only succeeds if Paystack confirms them."
                : "SHONAX verifies the account name with your bank before setting up settlements."}
            </p>
          </div>
        </div>

        {state.status !== "idle" ? (
          <div className="mt-4" aria-live="polite">
            <Notice
              tone={state.status === "success" ? "info" : "warning"}
              title={
                state.status === "success"
                  ? "Settlement account"
                  : "Could not update settlement account"
              }
            >
              <p>{state.message}</p>
            </Notice>
          </div>
        ) : null}

        <form action={formAction} className="mt-5 space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              {banks.length > 0 ? (
                <>
                  <label
                    htmlFor="payout-bank-name"
                    className="text-sm font-medium text-ink/70"
                  >
                    Bank
                  </label>
                  <select
                    id="payout-bank-name"
                    name="bankName"
                    defaultValue={
                      state.values?.bankName ?? account?.bankName ?? ""
                    }
                    required
                    disabled={pending}
                    aria-invalid={Boolean(state.fieldErrors.bankName)}
                    className="mt-2 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink shadow-sm outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-ivory/70"
                  >
                    <option value="">Select your bank</option>
                    {banks.map((bank) => (
                      <option key={bank.code} value={bank.name}>
                        {bank.name}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <TextField
                  id="payout-bank-name"
                  name="bankName"
                  label="Bank name"
                  placeholder="e.g. First City Monument Bank"
                  autoComplete="organization"
                  maxLength={200}
                  defaultValue={state.values?.bankName}
                  required
                  disabled={pending}
                  aria-invalid={Boolean(state.fieldErrors.bankName)}
                />
              )}
              <FieldError message={state.fieldErrors.bankName} />
              {banksError ? (
                <p className="mt-1.5 text-[11px] leading-5 text-ink/50">
                  {banksError}
                </p>
              ) : null}
            </div>
            <div>
              <TextField
                id="payout-account-number"
                name="accountNumber"
                label="Account number"
                placeholder="e.g. 0123456789"
                inputMode="numeric"
                autoComplete="off"
                maxLength={30}
                defaultValue={state.values?.accountNumber}
                required
                disabled={pending}
                aria-invalid={Boolean(state.fieldErrors.accountNumber)}
              />
              <FieldError message={state.fieldErrors.accountNumber} />
            </div>
          </div>

          {account?.settlementReady ? (
            <div className="rounded-xl border border-line bg-ivory/60 px-4 py-3">
              <label className="flex items-start gap-2.5 text-xs leading-5 text-ink/70">
                <input
                  type="checkbox"
                  name="confirmChange"
                  disabled={pending}
                  aria-invalid={Boolean(state.fieldErrors.confirmChange)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-line"
                />
                <span>
                  I understand that changing this account changes where my
                  settlements are paid.
                </span>
              </label>
              <FieldError message={state.fieldErrors.confirmChange} />
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={pending}
              className={buttonClasses("primary", "md")}
            >
              {pending
                ? "Verifying…"
                : account
                  ? "Verify and update account"
                  : "Verify and connect account"}
            </button>
            <p className="text-[11px] leading-5 text-ink/55">
              Nothing is saved if verification fails. You can try again
              with corrected details.
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
