"use client";

import { useState } from "react";
import { buttonClasses, type ButtonVariant } from "./button";
import { ShareIcon, CheckIcon } from "./icons";
import { shareOrCopyLink } from "@/lib/payments/share";

export function ShareButton({
  url,
  title,
  text,
  label = "Share",
  variant = "secondary",
  className = "",
  iconOnly = false,
}: {
  url: string;
  title?: string;
  text?: string;
  label?: string;
  variant?: ButtonVariant;
  className?: string;
  iconOnly?: boolean;
}) {
  const [message, setMessage] = useState<string | null>(null);

  async function handleShare() {
    setMessage(null);
    const outcome = await shareOrCopyLink({
      url,
      title: title ?? "SHONAX payment link",
      text: text ?? "Pay securely through SHONAX:",
    });
    if (outcome === "shared") setMessage("Shared");
    else if (outcome === "copied") setMessage("Link copied");
    else if (outcome === "failed") setMessage("Share failed — copy the link instead");
    else setMessage(null);

    if (outcome !== "aborted") {
      window.setTimeout(() => setMessage(null), 2_500);
    }
  }

  if (iconOnly) {
    return (
      <span className={`inline-flex flex-col items-start gap-1 ${className}`}>
        <button
          type="button"
          onClick={handleShare}
          className={buttonClasses(variant, "sm", "h-9 w-9 px-0")}
          aria-label={label}
          title={label}
        >
          <ShareIcon className="h-4 w-4" />
        </button>
        {message ? (
          <span role="status" className="text-[11px] font-medium text-brand-text">
            {message}
          </span>
        ) : null}
      </span>
    );
  }

  return (
    <span className={`inline-flex flex-col items-start gap-1 ${className}`}>
      <button
        type="button"
        onClick={handleShare}
        className={buttonClasses(variant, "sm")}
        aria-live="polite"
      >
        {message === "Link copied" ? (
          <CheckIcon className="h-4 w-4" />
        ) : (
          <ShareIcon className="h-4 w-4" />
        )}
        {message ?? label}
      </button>
    </span>
  );
}
