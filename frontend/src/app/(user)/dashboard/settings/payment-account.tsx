"use client";

import { useState, useEffect } from "react";
import { Badge, Notice } from "@/components/ui/feedback";
import { WalletIcon, CheckIcon, XIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function PaymentAccountPage() {
  const [payout, setPayout] = useState<{
    hasAccount: boolean | null;
    payout: { bankName: string; verifiedAccountName: string | null; subaccountCode: string | null } | null;
  }>({ hasAccount: null, payout: null });

  useEffect(() => {
    async function loadPayoutAccount() {
      try {
        const res = await fetch("/api/v1/account/payout-account", {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        });
        const data = await res.json();
        setPayout(data);
      } catch (err) {
        console.error("Failed to load payout account:", err);
      }
    }
    loadPayoutAccount();
  }, []);

  return (
    <div className="space-y-5">
      <h2 className="text-base font-semibold text-ink">Payment Account</h2>
      <p className="mt-1 text-xs leading-5 text-ink/60">
        SHONAX commission: 1% per successful transaction. Merchant share: 99% before
        payment-provider processing fees. Actual settlement follows Paystack's
        applicable settlement process.
      </p>

      {payout.hasAccount !== null ? (
        <Card className="p-5 sm:p-6">
          <dl className="space-y-3 text-sm">
            <div className="flex items-start justify-between gap-4">
              <dt className="text-ink/55">Bank</dt>
              <dd className="font-medium text-ink">{payout.payout?.bankName || "—"}</dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-ink/55">Account number</dt>
              <dd className="font-mono text-ink/60">
                {payout.payout?.accountNumber || "—"}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-ink/55">Verified account name</dt>
              <dd className="font-medium text-ink">
                {payout.payout?.verifiedAccountName || "—"}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4">
              <dt className="text-ink/55">Payout connection status</dt>
              <dd className={payout.payout?.subaccountCode ? "font-medium text-brand" : "text-ink/60"}>
                {payout.payout?.subaccountCode ? (
                  <Badge tone="neutral">Connected</Badge>
                ) : (
                  <span className="text-accent">Not connected</span>
                )}
              </dd>
            </div>
          </dl>

          {payout.payout?.subaccountCode ? (
            <p className="mt-3 text-xs text-ink/60">
              Your Paystack subaccount is active. 1% platform commission applies per
              successful transaction; merchant receives 99% before provider fees.
            </p>
          ) : (
            <p className="mt-3 text-xs text-ink/60">
              Connect your bank account to receive payouts. A Paystack subaccount will be
              created and linked to your merchant profile.
            </p>
          )}
        </Card>
      ) : (
        <Notice tone="warning">
          <p>No payout account found. Add your bank account to start receiving payouts.</p>
        </Notice>
      )}

      <Card className="p-5 sm:p-6">
        <h3 className="text-base font-semibold text-ink mb-4">Add Bank Account</h3>
        <div className="space-y-4">
          <div>
            <Label htmlId="bank-name" className="block text-sm font-medium text-ink">
              Bank name
            </Label>
            <Input
              id="bank-name"
              name="bank_name"
              placeholder="e.g. First City Bank"
              required
              className="w-full"
            />
          </div>
          <div>
            <Label htmlId="account-number" className="block text-sm font-medium text-ink">
              Account number
            </Label>
            <Input
              id="account-number"
              name="account_number"
              placeholder="e.g. 1234567890"
              type="tel"
              required
              className="w-full"
            />
          </div>
          <Button type="button" className="w-full">
            Add Bank Account
          </Button>
        </div>
      </Card>
    </div>
  );
}