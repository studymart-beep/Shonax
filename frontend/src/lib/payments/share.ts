/**
 * Framework-free copy/share helpers so the behaviour can be unit tested
 * without a DOM. Components inject the real browser implementations.
 */

export type ShareOutcome = "shared" | "copied" | "aborted" | "failed";

export type ShareDependencies = {
  share?: (data: { title?: string; text?: string; url: string }) => Promise<void>;
  copyText?: (value: string) => Promise<void>;
  canShare?: (data: { title?: string; text?: string; url: string }) => boolean;
};

export async function copyTextWithFallback(
  value: string,
  deps: {
    clipboard?: { writeText(value: string): Promise<void> } | null;
    fallbackCopy?: (value: string) => boolean;
  } = {},
): Promise<boolean> {
  const clipboard = deps.clipboard ?? (typeof navigator !== "undefined" ? navigator.clipboard : null);

  if (clipboard?.writeText) {
    try {
      await clipboard.writeText(value);
      return true;
    } catch {
      // Fall through to the textarea fallback below.
    }
  }

  if (deps.fallbackCopy) {
    try {
      return deps.fallbackCopy(value);
    } catch {
      return false;
    }
  }

  if (typeof document === "undefined") return false;

  try {
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(area);
    return copied;
  } catch {
    return false;
  }
}

export function supportsNativeShare(
  deps: ShareDependencies & { navigatorShare?: unknown } = {},
): boolean {
  const share = deps.share ?? (typeof navigator !== "undefined" ? navigator.share : undefined);
  if (typeof share !== "function") return false;
  if (deps.canShare) {
    try {
      return deps.canShare({ url: "https://example.com/pay/x" });
    } catch {
      return true;
    }
  }
  return true;
}

/**
 * Share with the Web Share API (Android share sheet) when supported, and
 * fall back to copying the link when it is unavailable or fails.
 */
export async function shareOrCopyLink(
  input: { url: string; title?: string; text?: string },
  deps: ShareDependencies = {},
): Promise<ShareOutcome> {
  const share =
    deps.share ?? (typeof navigator !== "undefined" ? navigator.share?.bind(navigator) : undefined);
  const canShare =
    deps.canShare ??
    (typeof navigator !== "undefined" && "canShare" in navigator
      ? navigator.canShare.bind(navigator)
      : undefined);

  const data = { title: input.title, text: input.text, url: input.url };

  if (typeof share === "function") {
    let allowed = true;
    if (canShare) {
      try {
        allowed = canShare(data);
      } catch {
        allowed = true;
      }
    }

    if (allowed) {
      try {
        await share(data);
        return "shared";
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return "aborted";
        }
        // Fall through to copy on any other share failure.
      }
    }
  }

  const copied = deps.copyText
    ? await deps.copyText(input.url).then(() => true).catch(() => false)
    : await copyTextWithFallback(input.url);

  return copied ? "copied" : "failed";
}
