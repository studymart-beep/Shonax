"use client";

import { useState } from "react";
import { LightbulbIcon, XIcon } from "@/components/ui/icons";

export function LinksTip() {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <div className="flex items-center gap-3 rounded-2xl bg-[#DFF3E4] fixed-light px-4 py-3.5">
      <LightbulbIcon className="h-6 w-6 shrink-0 text-brand-text" />
      <p className="min-w-0 flex-1 text-sm leading-6 text-ink/75">
        Share a payment link and get paid instantly from your customers.
      </p>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss tip"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink/60 transition-colors hover:bg-surface/60 hover:text-brand-text"
      >
        <XIcon className="h-4 w-4" />
      </button>
    </div>
  );
}
