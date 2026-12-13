"use client";

import { useState } from "react";
import { buttonClasses, type ButtonVariant } from "./button";
import { CopyIcon, CheckIcon } from "./icons";
import { copyTextWithFallback } from "@/lib/payments/share";

export function CopyButton({
  value,
  label = "Copy link",
  copiedLabel = "Link copied",
  variant = "secondary",
  className = "",
  iconOnly = false,
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
  variant?: ButtonVariant;
  className?: string;
  iconOnly?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);

  async function handleCopy() {
    setError(false);
    const ok = await copyTextWithFallback(value);
    if (!ok) {
      setError(true);
      window.setTimeout(() => setError(false), 3_000);
      return;
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2_000);
  }

  const display = error ? "Copy failed — long-press the link to copy it" : copied ? copiedLabel : label;

  if (iconOnly) {
    return (
      <span className={`inline-flex flex-col items-start gap-1 ${className}`}>
        <button
          type="button"
          onClick={handleCopy}
          className={buttonClasses(variant, "sm", "h-9 w-9 px-0")}
          aria-label={label}
          title={label}
        >
          {copied ? (
            <CheckIcon className="h-4 w-4" />
          ) : (
            <CopyIcon className="h-4 w-4" />
          )}
        </button>
        {(copied || error) ? (
          <span
            role="status"
            className={`text-[11px] font-medium ${error ? "text-accent-strong" : "text-brand-text"}`}
          >
            {display}
          </span>
        ) : null}
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={buttonClasses(variant, "sm", className)}
      aria-live="polite"
    >
      {copied ? <CheckIcon className="h-4 w-4" /> : <CopyIcon className="h-4 w-4" />}
      {display}
    </button>
  );
}
