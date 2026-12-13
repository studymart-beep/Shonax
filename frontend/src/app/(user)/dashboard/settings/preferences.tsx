"use client";

import { useState } from "react";
import { Badge, Notice } from "@/components/ui/feedback";
import { MoonSunIcon, FlagIcon, LanguageIcon, CalendarIcon, LayoutDashboardIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card } from "@/components/ui/card";

export function PreferencesPage() {
  const [preferences, setPreferences] = useState<{
    currency: string;
    appearance: "light" | "dark";
    language: string;
    dateFormat: string;
    region: string;
  }>({
    currency: "USD",
    appearance: "light",
    language: "en",
    dateFormat: "MMM D, YYYY",
    region: "NG",
  });

  // Supported currencies from the existing public currency catalog
  const supportedCurrencies = [
    { code: "USD", name: "US Dollar", symbol: "$" },
    { code: "NGN", name: "Nigerian Naira", symbol: "₦" },
    { code: "EUR", name: "Euro", symbol: "€" },
    { code: "GBP", name: "British Pound", symbol: "£" },
  ];

  return (
    <div className="space-y-5">
      <h2 className="text-base font-semibold text-ink">Preferences</h2>

      <Card className="p-5 sm:p-6">
        <h3 className="text-base font-semibold text-ink mb-4">Appearance</h3>

        <dl className="space-y-3 text-sm">
          <div className="flex items-start justify-between gap-4">
            <MoonSunIcon className="h-5 w-5 rounded-bg-brand text-white flex items-center justify-center text-[11px] font-semibold" />
            <div>
              <span className="font-medium text-ink">Appearance</span>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              onClick={() => setPreferences((p) => ({ ...p, appearance: "light" }))}
              className={preferences.appearance === "light" ? "bg-brand text-white" : ""}
            >
              Light
            </Button>
            <Button
              variant="outline"
              onClick={() => setPreferences((p) => ({ ...p, appearance: "dark" }))}
              className={preferences.appearance === "dark" ? "bg-brand text-white" : ""}
            >
              Dark
            </Button>
          </div>
          <p className="text-[11px] text-ink/60 mt-2">
            Appearance changes will be applied across the merchant dashboard.
          </p>
        </dl>
      </Card>

      <Card className="p-5 sm:p-6">
        <h3 className="text-base font-semibold text-ink mb-4">Preferred Currency</h3>

        <dl className="space-y-3 text-sm">
          <div className="flex items-start justify-between gap-4">
            <MoonSunIcon className="h-5 w-5 rounded-bg-brand text-white flex items-center justify-center text-[11px] font-semibold" />
            <div>
              <span className="font-medium text-ink">Currency</span>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {supportedCurrencies.map((curr) => (
              <Button
                key={curr.code}
                variant="outline"
                onClick={() => setPreferences((p) => ({ ...p, currency: curr.code }))}
                className={
                  preferences.currency === curr.code
                    ? "bg-brand text-white"
                    : ""
                }
              >
                {curr.symbol} {curr.name}
              </Button>
            ))}
          </div>
          <p className="text-[11px] text-ink/60 mt-2">
            Do not imply that changing a display preference changes the actual
            settlement currency of a payment.
          </p>
        </dl>
      </Card>

      <Card className="p-5 sm:p-6">
        <h3 className="text-base font-semibold text-ink mb-4">Language</h3>

        <dl className="space-y-3 text-sm">
          <div className="flex items-start justify-between gap-4">
            <LanguageIcon className="h-5 w-5 rounded-bg-brand text-white flex items-center justify-center text-[11px] font-semibold" />
            <div>
              <span className="font-medium text-ink">Language</span>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              onClick={() => setPreferences((p) => ({ ...p, language: "en" }))}
              className={preferences.language === "en" ? "bg-brand text-white" : ""}
            >
              English
            </Button>
            <Button
              variant="outline"
              onClick={() => setPreferences((p) => ({ ...p, language: "fr" }))}
              className={preferences.language === "fr" ? "bg-brand text-white" : ""}
            >
              Français
            </Button>
          </div>
          <p className="text-[11px] text-ink/60 mt-2">
            Language options are limited to those properly supported.
          </p>
        </dl>
      </Card>

      <Card className="p-5 sm:p-6">
        <h3 className="text-base font-semibold text-ink mb-4">Date Format</h3>

        <dl className="space-y-3 text-sm">
          <div className="flex items-start justify-between gap-4">
            <CalendarIcon className="h-5 w-5 rounded-bg-brand text-white flex items-center justify-center text-[11px] font-semibold" />
            <div>
              <span className="font-medium text-ink">Date format</span>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              onClick={() => setPreferences((p) => ({ ...p, dateFormat: "MMM D, YYYY" }))}
              className={preferences.dateFormat === "MMM D, YYYY" ? "bg-brand text-white" : ""}
            >
              MMM D, YYYY
            </Button>
            <Button
              variant="outline"
              onClick={() => setPreferences((p) => ({ ...p, dateFormat: "D MMM YYYY" }))}
              className={preferences.dateFormat === "D MMM YYYY" ? "bg-brand text-white" : ""}
            >
              D MMM YYYY
            </Button>
          </div>
          <p className="text-[11px] text-ink/60 mt-2">
            Apply date formatting consistently across the merchant dashboard.
          </p>
        </dl>
      </Card>

      <Card className="p-5 sm:p-6">
        <h3 className="text-base font-semibold text-ink mb-4">Regional Preferences</h3>

        <dl className="space-y-3 text-sm">
          <div className="flex items-start justify-between gap-4">
            <FlagIcon className="h-5 w-5 rounded-bg-brand text-white flex items-center justify-center text-[11px] font-semibold" />
            <div>
              <span className="font-medium text-ink">Region</span>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              onClick={() => setPreferences((p) => ({ ...p, region: "NG" }))}
              className={preferences.region === "NG" ? "bg-brand text-white" : ""}
            >
              Nigeria (NGN)
            </Button>
            <Button
              variant="outline"
              onClick={() => setPreferences((p) => ({ ...p, region: "GH" }))}
              className={preferences.region === "GH" ? "bg-brand text-white" : ""}
            >
              Ghana (GHS)
            </Button>
          </div>
          <p className="text-[11px] text-ink/60 mt-2">
            Regional preferences where supported.
          </p>
        </dl>
      </Card>
    </div>
  );
}