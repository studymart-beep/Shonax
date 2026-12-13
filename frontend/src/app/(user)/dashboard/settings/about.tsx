"use client";

import { Badge, Notice } from "@/components/ui/feedback";
import { ShieldCheckIcon, InfoIcon } from "@/components/ui/icons";
import { Card } from "@/components/ui/card";

export function AboutPage() {
  return (
    <div className="space-y-5">
      <h2 className="text-base font-semibold text-ink">About SHONAX</h2>

      <Card className="p-5 sm:p-6">
        <dl className="space-y-3 text-sm">
          <div className="flex items-start justify-between gap-4">
            <ShieldCheckIcon className="h-5 w-5 rounded-bg-brand text-white flex items-center justify-center text-[11px] font-semibold" />
            <dt className="text-ink/55">Official logo</dt>
            <dd>
              <img
                src="/logo.svg"
                alt="SHONAX logo"
                className="h-12 w-auto"
              />
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4">
            <dt className="text-ink/55">SHONAX description</dt>
            <dd className="max-w-sm text-ink">
              SHONAX brings payment links, collections, customers and payment records
              into one focused workspace. Manage your payment links, collect
              payments online, track customers and view payment records all in one
              place.
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4">
            <dt className="text-ink/55">App version</dt>
            <dd>0.1.0</dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}