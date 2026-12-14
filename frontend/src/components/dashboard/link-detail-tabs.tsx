"use client";

import { useState, type ReactNode } from "react";

type TabId = "payments" | "summary" | "share";

const TABS: { id: TabId; label: string }[] = [
  { id: "payments", label: "Payments" },
  { id: "summary", label: "Summary" },
  { id: "share", label: "Share Stats" },
];

/**
 * Payments / Summary / Share Stats tabs for a payment-link details page.
 * Panels are server-rendered and passed in as props, so all payment figures
 * continue to come from the authenticated API responses.
 */
export function LinkDetailTabs({
  payments,
  summary,
  share,
  initialTab,
}: {
  payments: ReactNode;
  summary: ReactNode;
  share: ReactNode;
  /** Deep link target, e.g. the Summary tab from "View Analytics". */
  initialTab?: string;
}) {
  const [active, setActive] = useState<TabId>(() =>
    TABS.some((tab) => tab.id === initialTab) ? (initialTab as TabId) : "payments",
  );

  return (
    <div>
      <div
        role="tablist"
        aria-label="Payment link details"
        className="flex overflow-x-auto border-b border-line"
      >
        {TABS.map((tab) => {
          const selected = active === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`link-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`link-panel-${tab.id}`}
              onClick={() => setActive(tab.id)}
              className={`shrink-0 border-b-2 px-4 py-3 text-sm font-semibold transition-colors sm:px-5 ${
                selected
                  ? "border-brand text-brand-text"
                  : "border-transparent text-ink/55 hover:text-brand-text"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`link-panel-${active}`}
        aria-labelledby={`link-tab-${active}`}
        className="pt-5"
      >
        {active === "payments" ? payments : active === "summary" ? summary : share}
      </div>
    </div>
  );
}
